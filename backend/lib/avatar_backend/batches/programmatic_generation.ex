defmodule AvatarBackend.Batches.ProgrammaticGeneration do
  @moduledoc """
  Expands structured generation recipes into concrete batch job specs.

  Recipes are intentionally transport-shaped maps so controllers, scripts, and
  internal callers can submit the same payload:

      %{
        "promptTemplate" => "A {{style}} avatar of {{subject}}",
        "variables" => %{
          "style" => ["cinematic", "editorial"],
          "subject" => ["founder", "designer"]
        },
        "variants" => 2,
        "model" => "google/gemini-2.5-flash-image"
      }

  Each variable list is expanded as a Cartesian product. `{{variant}}` and
  `{{index}}` are available as generated placeholders for repeated jobs.
  """

  @max_variable_name_chars 64
  @default_max_prompt_chars 4_000
  @default_max_variables 20
  @default_max_values_per_variable 100
  @default_max_matrix_rows 100
  @default_procedural_count 4
  @placeholder ~r/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/

  @type recipe :: map()
  @type job_spec :: %{
          required(:prompt) => String.t(),
          optional(:model) => String.t(),
          optional(:reference_image) => String.t()
        }

  @doc "Expands one recipe or a list of recipes into concrete batch job specs."
  def expand(recipe_or_recipes, opts \\ [])

  def expand(recipes, opts) when is_list(recipes) do
    expand_recipes(recipes, %{}, opts)
  end

  def expand(recipe_set, opts) when is_map(recipe_set) do
    case map_get(recipe_set, "recipes", :recipes) do
      nil ->
        with {:ok, jobs} <- expand_one(recipe_set, opts) do
          limit_total({:ok, jobs}, opts)
        end

      recipes when is_list(recipes) ->
        with {:ok, defaults} <- normalize_defaults(recipe_set) do
          expand_recipes(recipes, defaults, opts)
        end

      _other ->
        {:error, :invalid_generation_program}
    end
  end

  def expand(_recipe, _opts), do: {:error, :invalid_generation_program}

  defp expand_recipes(recipes, defaults, opts) do
    recipes
    |> Enum.reduce_while({:ok, []}, fn recipe, {:ok, acc} ->
      with {:ok, recipe} <- apply_defaults(recipe, defaults),
           {:ok, jobs} <- expand_one(recipe, opts) do
        {:cont, {:ok, [jobs | acc]}}
      else
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> flatten_jobs()
    |> limit_total(opts)
  end

  defp flatten_jobs({:ok, chunks}), do: {:ok, chunks |> Enum.reverse() |> List.flatten()}
  defp flatten_jobs(error), do: error

  defp normalize_defaults(recipe_set) do
    defaults =
      first_present(recipe_set, [{"defaults", :defaults}, {"jobDefaults", :job_defaults}])

    cond do
      is_nil(defaults) -> {:ok, %{}}
      is_map(defaults) -> {:ok, defaults}
      true -> {:error, :invalid_generation_program}
    end
  end

  defp apply_defaults(recipe, defaults) when is_map(recipe) do
    with {:ok, variables} <- merge_default_variables(defaults, recipe) do
      merged = Map.merge(defaults, recipe)

      if is_nil(variables) do
        {:ok, merged}
      else
        {:ok, Map.put(merged, "variables", variables)}
      end
    end
  end

  defp apply_defaults(recipe, _defaults), do: {:ok, recipe}

  defp merge_default_variables(defaults, recipe) do
    default_variables = map_get(defaults, "variables", :variables)
    recipe_variables = map_get(recipe, "variables", :variables)

    cond do
      is_nil(default_variables) and is_nil(recipe_variables) ->
        {:ok, nil}

      is_nil(default_variables) ->
        {:ok, recipe_variables}

      is_nil(recipe_variables) ->
        {:ok, default_variables}

      true ->
        with {:ok, default_pairs} <- normalize_variables(default_variables),
             {:ok, recipe_pairs} <- normalize_variables(recipe_variables) do
          recipe_names = MapSet.new(recipe_pairs, fn {name, _values} -> name end)

          variables =
            default_pairs
            |> Enum.reject(fn {name, _values} -> MapSet.member?(recipe_names, name) end)
            |> Kernel.++(recipe_pairs)
            |> Enum.map(fn {name, values} -> %{"name" => name, "values" => values} end)

          {:ok, variables}
        end
    end
  end

  defp expand_one(recipe, opts) when is_map(recipe) do
    if procedural_recipe?(recipe) do
      expand_procedural(recipe, opts)
    else
      with {:ok, template} <- normalize_template(recipe, opts),
           {:ok, variables} <- normalize_variables(variable_source(recipe)),
           {:ok, variants} <- normalize_variants(variant_count(recipe)),
           {:ok, strategy} <- normalize_matrix_strategy(recipe),
           {:ok, include_rows} <- normalize_matrix_rows(matrix_rows(recipe, "include", :include)),
           {:ok, exclude_rows} <- normalize_matrix_rows(matrix_rows(recipe, "exclude", :exclude)),
           :ok <- validate_dimensions(variables, opts),
           :ok <- validate_matrix_rows(include_rows, exclude_rows, opts),
           :ok <- validate_template_variables(template, variables, include_rows),
           {:ok, combinations} <- variable_combinations(variables, strategy),
           combinations <- apply_matrix_rows(combinations, include_rows, exclude_rows),
           :ok <- validate_expanded_count(combinations, variants, opts) do
        build_jobs(template, combinations, variants, recipe, opts)
      end
    end
  end

  defp expand_one(_recipe, _opts), do: {:error, :invalid_generation_program}

  defp expand_procedural(recipe, opts) do
    max_jobs = Keyword.get(opts, :max_jobs, 100)
    max_prompt_chars = Keyword.get(opts, :max_prompt_chars, @default_max_prompt_chars)

    with {:ok, count} <- normalize_procedural_count(recipe),
         :ok <- validate_procedural_count(count, max_jobs),
         {:ok, prompts} <-
           AvatarBackend.PromptPlanner.generate(%{
             count: count,
             recipe: procedural_recipe_payload(recipe),
             max_prompt_chars: max_prompt_chars
           }),
         {:ok, prompts} <- normalize_procedural_prompts(prompts, count, max_prompt_chars) do
      model = map_get(recipe, "model", :model)
      reference_image = map_get(recipe, "referenceImage", :reference_image)
      style_edits = style_edits(recipe)

      {:ok,
       Enum.map(prompts, fn prompt ->
         %{
           prompt: prompt,
           model: model,
           reference_image: reference_image,
           style_edits: style_edits
         }
       end)}
    end
  end

  defp procedural_recipe?(recipe) do
    truthy?(map_get(recipe, "procedural", :procedural)) ||
      truthy?(map_get(recipe, "generatePrompts", :generate_prompts)) ||
      is_map(map_get(recipe, "promptGenerator", :prompt_generator))
  end

  defp procedural_recipe_payload(recipe) do
    procedural = map_get(recipe, "procedural", :procedural)
    generator = map_get(recipe, "promptGenerator", :prompt_generator)

    cond do
      is_map(procedural) -> Map.merge(recipe, procedural)
      is_map(generator) -> Map.merge(recipe, generator)
      true -> recipe
    end
    |> Map.drop(["referenceImage", :reference_image])
  end

  defp normalize_procedural_count(recipe) do
    source =
      first_present(recipe, [
        {"count", :count},
        {"variants", :variants},
        {"repeat", :repeat},
        {"repeats", :repeats}
      ]) ||
        procedural_count(recipe)

    normalize_variants(source || @default_procedural_count)
  end

  defp procedural_count(recipe) do
    procedural = map_get(recipe, "procedural", :procedural)
    generator = map_get(recipe, "promptGenerator", :prompt_generator)

    cond do
      is_map(procedural) ->
        first_present(procedural, [{"count", :count}, {"variants", :variants}])

      is_map(generator) ->
        first_present(generator, [{"count", :count}, {"variants", :variants}])

      true ->
        nil
    end
  end

  defp validate_procedural_count(count, max_jobs) do
    cond do
      count <= 0 -> {:error, :invalid_variant_count}
      count > max_jobs -> {:error, :too_many_jobs}
      true -> :ok
    end
  end

  defp normalize_procedural_prompts(prompts, count, max_prompt_chars) when is_list(prompts) do
    normalized =
      prompts
      |> Enum.reduce_while({:ok, []}, fn prompt, {:ok, acc} ->
        case normalize_procedural_prompt(prompt, max_prompt_chars) do
          {:ok, normalized} -> {:cont, {:ok, [normalized | acc]}}
          {:error, reason} -> {:halt, {:error, reason}}
        end
      end)

    with {:ok, prompts} <- normalized,
         prompts <- Enum.reverse(prompts),
         :ok <- validate_procedural_prompts(prompts, count) do
      {:ok, prompts}
    end
  end

  defp normalize_procedural_prompts(_prompts, _count, _max_prompt_chars),
    do: {:error, :invalid_procedural_prompt_response}

  defp normalize_procedural_prompt(prompt, max_prompt_chars) when is_binary(prompt) do
    trimmed = String.trim(prompt)

    cond do
      trimmed == "" -> {:error, :invalid_procedural_prompt_response}
      byte_size(trimmed) > max_prompt_chars -> {:error, :payload_too_large}
      true -> {:ok, trimmed}
    end
  end

  defp normalize_procedural_prompt(_prompt, _max_prompt_chars),
    do: {:error, :invalid_procedural_prompt_response}

  defp validate_procedural_prompts(prompts, count) do
    unique_count =
      prompts
      |> Enum.map(&String.downcase/1)
      |> MapSet.new()
      |> MapSet.size()

    cond do
      length(prompts) != count -> {:error, :procedural_prompt_count_mismatch}
      unique_count != length(prompts) -> {:error, :duplicate_procedural_prompts}
      true -> :ok
    end
  end

  defp truthy?(true), do: true
  defp truthy?(value) when is_map(value), do: true
  defp truthy?(_value), do: false

  defp normalize_template(recipe, opts) do
    case compose_template(recipe) do
      {:ok, template} ->
        normalize_template_string(template, opts)

      {:error, reason} ->
        {:error, reason}
    end
  end

  defp compose_template(recipe) do
    base =
      map_get(recipe, "promptTemplate", :prompt_template) ||
        map_get(recipe, "template", :template) ||
        map_get(recipe, "prompt", :prompt) ||
        map_get(recipe, "basePrompt", :base_prompt)

    with {:ok, base} <- prompt_base(base, recipe),
         {:ok, prefix} <-
           optional_template_part(recipe, [{"promptPrefix", :prompt_prefix}, {"prefix", :prefix}]),
         {:ok, suffix} <-
           optional_template_part(recipe, [{"promptSuffix", :prompt_suffix}, {"suffix", :suffix}]) do
      template =
        [prefix, base, suffix]
        |> Enum.reject(&is_nil/1)
        |> Enum.map(&String.trim/1)
        |> Enum.reject(&(&1 == ""))
        |> Enum.join(" ")

      {:ok, template}
    end
  end

  defp prompt_base(nil, recipe) do
    case map_get(recipe, "promptParts", :prompt_parts) do
      nil -> {:error, :missing_prompt_template}
      parts -> prompt_parts(parts, prompt_separator(recipe))
    end
  end

  defp prompt_base(base, _recipe), do: {:ok, base}

  defp prompt_parts(parts, separator) when is_list(parts) do
    parts
    |> Enum.reduce_while({:ok, []}, fn part, {:ok, acc} ->
      case prompt_part(part) do
        {:ok, value} -> {:cont, {:ok, [value | acc]}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, []} ->
        {:error, :missing_prompt_template}

      {:ok, values} ->
        values =
          values
          |> Enum.reverse()
          |> Enum.map(&String.trim/1)
          |> Enum.reject(&(&1 == ""))

        if values == [] do
          {:error, :missing_prompt_template}
        else
          {:ok, Enum.join(values, separator)}
        end

      error ->
        error
    end
  end

  defp prompt_parts(_parts, _separator), do: {:error, :invalid_prompt_parts}

  defp prompt_part(part) when is_binary(part), do: {:ok, part}

  defp prompt_part(part) when is_map(part) do
    case map_get(part, "text", :text) do
      text when is_binary(text) -> {:ok, text}
      _ -> {:error, :invalid_prompt_parts}
    end
  end

  defp prompt_part(_part), do: {:error, :invalid_prompt_parts}

  defp prompt_separator(recipe) do
    case map_get(recipe, "promptSeparator", :prompt_separator) ||
           map_get(recipe, "separator", :separator) do
      separator when is_binary(separator) -> separator
      _ -> ", "
    end
  end

  defp optional_template_part(recipe, keys) do
    case first_present(recipe, keys) do
      nil -> {:ok, nil}
      value when is_binary(value) -> {:ok, value}
      _ -> {:error, :invalid_prompt_parts}
    end
  end

  defp normalize_template_string(template, opts) do
    case template do
      value when is_binary(value) ->
        trimmed = String.trim(value)
        max_prompt_chars = Keyword.get(opts, :max_prompt_chars, @default_max_prompt_chars)

        cond do
          trimmed == "" -> {:error, :missing_prompt_template}
          byte_size(trimmed) > max_prompt_chars -> {:error, :payload_too_large}
          true -> {:ok, trimmed}
        end

      _ ->
        {:error, :missing_prompt_template}
    end
  end

  defp normalize_variables(nil), do: {:ok, []}

  defp normalize_variables(variables) when is_map(variables) do
    variables
    |> Enum.reduce_while({:ok, []}, fn {name, raw_values}, {:ok, acc} ->
      with {:ok, name} <- normalize_variable_name(name),
           {:ok, values} <- normalize_variable_values(raw_values) do
        {:cont, {:ok, [{name, values} | acc]}}
      else
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, pairs} -> {:ok, Enum.sort_by(pairs, fn {name, _values} -> name end)}
      error -> error
    end
  end

  defp normalize_variables(variables) when is_list(variables) do
    variables
    |> Enum.reduce_while({:ok, []}, fn variable, {:ok, acc} ->
      with {:ok, name, raw_values} <- variable_entry(variable),
           {:ok, name} <- normalize_variable_name(name),
           {:ok, values} <- normalize_variable_values(raw_values) do
        {:cont, {:ok, [{name, values} | acc]}}
      else
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, pairs} -> {:ok, Enum.reverse(pairs)}
      error -> error
    end
  end

  defp normalize_variables(_variables), do: {:error, :invalid_variables}

  defp variable_source(recipe) do
    case map_get(recipe, "variables", :variables) do
      nil -> matrix_variables(recipe)
      variables -> variables
    end
  end

  defp matrix_variables(recipe) do
    case map_get(recipe, "matrix", :matrix) do
      matrix when is_map(matrix) ->
        Map.drop(matrix, ["include", :include, "exclude", :exclude, "strategy", :strategy])

      _ ->
        nil
    end
  end

  defp variable_entry(variable) when is_map(variable) do
    name = map_get(variable, "name", :name)
    values = map_get(variable, "values", :values)

    if is_nil(name) or is_nil(values) do
      {:error, :invalid_variables}
    else
      {:ok, name, values}
    end
  end

  defp variable_entry(_variable), do: {:error, :invalid_variables}

  defp normalize_variable_name(name) when is_binary(name) do
    trimmed = String.trim(name)

    cond do
      trimmed == "" -> {:error, :invalid_variables}
      byte_size(trimmed) > @max_variable_name_chars -> {:error, :invalid_variables}
      Regex.match?(~r/^[a-zA-Z0-9_.-]+$/, trimmed) -> {:ok, trimmed}
      true -> {:error, :invalid_variables}
    end
  end

  defp normalize_variable_name(name) when is_atom(name),
    do: normalize_variable_name(Atom.to_string(name))

  defp normalize_variable_name(_name), do: {:error, :invalid_variables}

  defp normalize_variable_values(values) when is_list(values) do
    values
    |> Enum.reduce_while({:ok, []}, fn value, {:ok, acc} ->
      case normalize_variable_value(value) do
        {:ok, normalized} -> {:cont, {:ok, [normalized | acc]}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, []} -> {:error, :invalid_variables}
      {:ok, normalized} -> {:ok, Enum.reverse(normalized)}
      error -> error
    end
  end

  defp normalize_variable_values(value) do
    with {:ok, normalized} <- normalize_variable_value(value) do
      {:ok, [normalized]}
    end
  end

  defp normalize_variable_value(value) when is_binary(value) do
    trimmed = String.trim(value)

    if trimmed == "" do
      {:error, :invalid_variables}
    else
      {:ok, trimmed}
    end
  end

  defp normalize_variable_value(value) when is_integer(value), do: {:ok, Integer.to_string(value)}

  defp normalize_variable_value(value) when is_float(value),
    do: {:ok, :erlang.float_to_binary(value, [:compact])}

  defp normalize_variable_value(value) when is_boolean(value), do: {:ok, Atom.to_string(value)}
  defp normalize_variable_value(_value), do: {:error, :invalid_variables}

  defp variant_count(recipe) do
    first_present(recipe, [
      {"variants", :variants},
      {"repeat", :repeat},
      {"repeats", :repeats},
      {"count", :count}
    ])
  end

  defp normalize_variants(nil), do: {:ok, 1}
  defp normalize_variants(value) when is_integer(value) and value > 0, do: {:ok, value}

  defp normalize_variants(value) when is_binary(value) do
    case Integer.parse(String.trim(value)) do
      {int, ""} when int > 0 -> {:ok, int}
      _ -> {:error, :invalid_variant_count}
    end
  end

  defp normalize_variants(_value), do: {:error, :invalid_variant_count}

  defp normalize_matrix_strategy(recipe) do
    case map_get(recipe, "matrixStrategy", :matrix_strategy) ||
           map_get(recipe, "strategy", :strategy) ||
           map_get(recipe, "expansion", :expansion) ||
           matrix_strategy(recipe) do
      nil -> {:ok, :cartesian}
      "cartesian" -> {:ok, :cartesian}
      "matrix" -> {:ok, :cartesian}
      "zip" -> {:ok, :zip}
      "paired" -> {:ok, :zip}
      value when is_atom(value) and value in [:cartesian, :zip] -> {:ok, value}
      _ -> {:error, :invalid_matrix_strategy}
    end
  end

  defp matrix_strategy(recipe) do
    case map_get(recipe, "matrix", :matrix) do
      matrix when is_map(matrix) -> map_get(matrix, "strategy", :strategy)
      _ -> nil
    end
  end

  defp validate_dimensions(variables, opts) do
    max_variables = Keyword.get(opts, :max_variables, @default_max_variables)
    max_values = Keyword.get(opts, :max_values_per_variable, @default_max_values_per_variable)
    max_prompt_chars = Keyword.get(opts, :max_prompt_chars, @default_max_prompt_chars)
    names = Enum.map(variables, fn {name, _values} -> name end)

    cond do
      length(variables) > max_variables ->
        {:error, :too_many_variables}

      length(names) != length(Enum.uniq(names)) ->
        {:error, :invalid_variables}

      Enum.any?(variables, fn {_name, values} -> length(values) > max_values end) ->
        {:error, :too_many_variable_values}

      Enum.any?(variables, fn {_name, values} ->
        Enum.any?(values, &(byte_size(&1) > max_prompt_chars))
      end) ->
        {:error, :payload_too_large}

      true ->
        :ok
    end
  end

  defp normalize_matrix_rows(nil), do: {:ok, []}

  defp normalize_matrix_rows(rows) when is_list(rows) do
    rows
    |> Enum.reduce_while({:ok, []}, fn row, {:ok, acc} ->
      case normalize_matrix_row(row) do
        {:ok, normalized} -> {:cont, {:ok, [normalized | acc]}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, rows} -> {:ok, Enum.reverse(rows)}
      error -> error
    end
  end

  defp normalize_matrix_rows(_rows), do: {:error, :invalid_matrix_rows}

  defp normalize_matrix_row(row) when is_map(row) do
    row
    |> Enum.reduce_while({:ok, []}, fn {name, value}, {:ok, acc} ->
      with {:ok, name} <- normalize_variable_name(name),
           {:ok, value} <- normalize_variable_value(value) do
        {:cont, {:ok, [{name, value} | acc]}}
      else
        {:error, _reason} -> {:halt, {:error, :invalid_matrix_rows}}
      end
    end)
    |> case do
      {:ok, []} -> {:error, :invalid_matrix_rows}
      {:ok, pairs} -> {:ok, Map.new(pairs)}
      error -> error
    end
  end

  defp normalize_matrix_row(_row), do: {:error, :invalid_matrix_rows}

  defp validate_matrix_rows(include_rows, exclude_rows, opts) do
    max_rows = Keyword.get(opts, :max_matrix_rows, @default_max_matrix_rows)
    max_variables = Keyword.get(opts, :max_variables, @default_max_variables)
    max_prompt_chars = Keyword.get(opts, :max_prompt_chars, @default_max_prompt_chars)
    rows = include_rows ++ exclude_rows

    cond do
      length(include_rows) > max_rows or length(exclude_rows) > max_rows ->
        {:error, :too_many_matrix_rows}

      Enum.any?(rows, &(map_size(&1) > max_variables)) ->
        {:error, :too_many_variables}

      Enum.any?(rows, fn row ->
        Enum.any?(Map.values(row), &(byte_size(&1) > max_prompt_chars))
      end) ->
        {:error, :payload_too_large}

      true ->
        :ok
    end
  end

  defp validate_expanded_count(combinations, variants, opts) do
    count = length(combinations) * variants
    max_jobs = Keyword.get(opts, :max_jobs, 100)

    cond do
      count == 0 -> {:error, :empty_batch}
      count > max_jobs -> {:error, :too_many_jobs}
      true -> :ok
    end
  end

  defp validate_template_variables(template, variables, include_rows) do
    include_names =
      include_rows
      |> Enum.flat_map(&Map.keys/1)
      |> MapSet.new()

    allowed =
      variables
      |> Enum.map(fn {name, _values} -> name end)
      |> MapSet.new()
      |> MapSet.union(include_names)
      |> MapSet.put("variant")
      |> MapSet.put("index")

    unresolved =
      @placeholder
      |> Regex.scan(template, capture: :all_but_first)
      |> List.flatten()
      |> Enum.reject(&MapSet.member?(allowed, &1))

    if unresolved == [] do
      :ok
    else
      {:error, :unresolved_template_variables}
    end
  end

  defp limit_total({:ok, jobs}, opts) do
    cond do
      jobs == [] -> {:error, :empty_batch}
      length(jobs) > Keyword.get(opts, :max_jobs, 100) -> {:error, :too_many_jobs}
      true -> {:ok, jobs}
    end
  end

  defp limit_total(error, _opts), do: error

  defp build_jobs(template, combinations, variants, recipe, opts) do
    model = map_get(recipe, "model", :model)
    reference_image = map_get(recipe, "referenceImage", :reference_image)
    style_edits = style_edits(recipe)
    max_prompt_chars = Keyword.get(opts, :max_prompt_chars, @default_max_prompt_chars)

    combinations
    |> Enum.flat_map(fn combination ->
      Enum.map(1..variants, fn variant ->
        {combination, variant}
      end)
    end)
    |> Enum.with_index(1)
    |> Enum.reduce_while({:ok, []}, fn {{combination, variant}, index}, {:ok, acc} ->
      case build_job(
             template,
             combination,
             variant,
             index,
             model,
             reference_image,
             style_edits,
             max_prompt_chars
           ) do
        {:ok, job} -> {:cont, {:ok, [job | acc]}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, jobs} -> {:ok, Enum.reverse(jobs)}
      error -> error
    end
  end

  defp build_job(
         template,
         combination,
         variant,
         index,
         model,
         reference_image,
         style_edits,
         max_prompt_chars
       ) do
    generated =
      combination
      |> Map.put("variant", Integer.to_string(variant))
      |> Map.put("index", Integer.to_string(index))

    prompt = render_template(template, generated)

    cond do
      Regex.match?(@placeholder, prompt) ->
        {:error, :unresolved_template_variables}

      byte_size(prompt) > max_prompt_chars ->
        {:error, :payload_too_large}

      true ->
        {:ok,
         %{
           prompt: prompt,
           model: model,
           reference_image: reference_image,
           style_edits: style_edits
         }}
    end
  end

  defp variable_combinations([], _strategy), do: {:ok, [%{}]}

  defp variable_combinations(variables, :cartesian) do
    {:ok, cartesian_combinations(variables)}
  end

  defp variable_combinations(variables, :zip) do
    with {:ok, count} <- zip_count(variables) do
      combinations =
        for index <- 0..(count - 1) do
          Map.new(variables, fn {name, values} -> {name, Enum.at(values, index)} end)
        end

      {:ok, combinations}
    end
  end

  defp apply_matrix_rows(combinations, include_rows, exclude_rows) do
    combinations
    |> Enum.reject(fn combination -> Enum.any?(exclude_rows, &row_matches?(&1, combination)) end)
    |> drop_empty_base_for_include(include_rows)
    |> Kernel.++(include_rows)
  end

  defp drop_empty_base_for_include([empty], include_rows)
       when map_size(empty) == 0 and include_rows != [],
       do: []

  defp drop_empty_base_for_include(combinations, _include_rows), do: combinations

  defp row_matches?(row, combination) do
    Enum.all?(row, fn {key, value} -> Map.get(combination, key) == value end)
  end

  defp cartesian_combinations([]), do: [%{}]

  defp cartesian_combinations([{name, values} | rest]) do
    for value <- values,
        combination <- cartesian_combinations(rest) do
      Map.put(combination, name, value)
    end
  end

  defp zip_count(variables) do
    counts = Enum.map(variables, fn {_name, values} -> length(values) end)

    case Enum.uniq(counts) do
      [count] -> {:ok, count}
      _ -> {:error, :invalid_zip_variables}
    end
  end

  defp matrix_rows(recipe, string_key, atom_key) do
    first_present(recipe, [{string_key, atom_key}]) ||
      matrix_rows_from_matrix(recipe, string_key, atom_key)
  end

  defp matrix_rows_from_matrix(recipe, string_key, atom_key) do
    case map_get(recipe, "matrix", :matrix) do
      matrix when is_map(matrix) -> map_get(matrix, string_key, atom_key)
      _ -> nil
    end
  end

  defp style_edits(recipe) do
    map_get(recipe, "styleEdits", :style_edits) ||
      map_get(recipe, "edits", :edits) ||
      procedural_style_edits(recipe) ||
      []
  end

  defp procedural_style_edits(recipe) do
    procedural = map_get(recipe, "procedural", :procedural)
    generator = map_get(recipe, "promptGenerator", :prompt_generator)

    cond do
      is_map(procedural) ->
        map_get(procedural, "styleEdits", :style_edits) || map_get(procedural, "edits", :edits)

      is_map(generator) ->
        map_get(generator, "styleEdits", :style_edits) || map_get(generator, "edits", :edits)

      true ->
        nil
    end
  end

  defp render_template(template, values) do
    Regex.replace(@placeholder, template, fn _match, name ->
      Map.get(values, name, "{{#{name}}}")
    end)
  end

  defp map_get(map, string_key, atom_key) do
    case Map.fetch(map, string_key) do
      {:ok, value} -> value
      :error -> Map.get(map, atom_key)
    end
  end

  defp first_present(map, keys) do
    Enum.reduce_while(keys, nil, fn {string_key, atom_key}, _acc ->
      case Map.fetch(map, string_key) do
        {:ok, value} ->
          {:halt, value}

        :error ->
          case Map.fetch(map, atom_key) do
            {:ok, value} -> {:halt, value}
            :error -> {:cont, nil}
          end
      end
    end)
  end
end
