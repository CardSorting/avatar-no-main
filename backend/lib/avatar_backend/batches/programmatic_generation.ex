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
      recipe = apply_defaults(recipe, defaults)

      case expand_one(recipe, opts) do
        {:ok, jobs} -> {:cont, {:ok, [jobs | acc]}}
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

  defp apply_defaults(recipe, defaults) when is_map(recipe), do: Map.merge(defaults, recipe)
  defp apply_defaults(recipe, _defaults), do: recipe

  defp expand_one(recipe, opts) when is_map(recipe) do
    with {:ok, template} <- normalize_template(recipe, opts),
         {:ok, variables} <- normalize_variables(map_get(recipe, "variables", :variables)),
         {:ok, variants} <- normalize_variants(map_get(recipe, "variants", :variants)),
         :ok <- validate_dimensions(variables, opts),
         :ok <- validate_template_variables(template, variables),
         :ok <- validate_expanded_count(variables, variants, opts) do
      build_jobs(template, variables, variants, recipe, opts)
    end
  end

  defp expand_one(_recipe, _opts), do: {:error, :invalid_generation_program}

  defp normalize_template(recipe, opts) do
    template =
      map_get(recipe, "promptTemplate", :prompt_template) ||
        map_get(recipe, "template", :template) ||
        map_get(recipe, "prompt", :prompt)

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

  defp normalize_variants(nil), do: {:ok, 1}
  defp normalize_variants(value) when is_integer(value) and value > 0, do: {:ok, value}

  defp normalize_variants(value) when is_binary(value) do
    case Integer.parse(String.trim(value)) do
      {int, ""} when int > 0 -> {:ok, int}
      _ -> {:error, :invalid_variant_count}
    end
  end

  defp normalize_variants(_value), do: {:error, :invalid_variant_count}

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

  defp validate_expanded_count(variables, variants, opts) do
    count = max(1, combination_count(variables)) * variants
    max_jobs = Keyword.get(opts, :max_jobs, 100)

    cond do
      count == 0 -> {:error, :empty_batch}
      count > max_jobs -> {:error, :too_many_jobs}
      true -> :ok
    end
  end

  defp validate_template_variables(template, variables) do
    allowed =
      variables
      |> Enum.map(fn {name, _values} -> name end)
      |> MapSet.new()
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

  defp build_jobs(template, variables, variants, recipe, opts) do
    combinations = variable_combinations(variables)
    model = map_get(recipe, "model", :model)
    reference_image = map_get(recipe, "referenceImage", :reference_image)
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

  defp build_job(template, combination, variant, index, model, reference_image, max_prompt_chars) do
    generated =
      combination
      |> Map.put("variant", Integer.to_string(variant))
      |> Map.put("index", Integer.to_string(index))

    prompt = render_template(template, generated)

    if byte_size(prompt) > max_prompt_chars do
      {:error, :payload_too_large}
    else
      {:ok, %{prompt: prompt, model: model, reference_image: reference_image}}
    end
  end

  defp variable_combinations([]), do: [%{}]

  defp variable_combinations([{name, values} | rest]) do
    for value <- values,
        combination <- variable_combinations(rest) do
      Map.put(combination, name, value)
    end
  end

  defp combination_count([]), do: 1

  defp combination_count(variables) do
    Enum.reduce(variables, 1, fn {_name, values}, acc -> acc * length(values) end)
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
