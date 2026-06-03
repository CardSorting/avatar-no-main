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
  @default_max_collection_tiers 8
  @default_max_edits_per_tier 50
  @placeholder ~r/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/

  alias AvatarBackend.Batches.GachaRarity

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

  @doc """
  Summarizes expanded collection edits for preview and automation dashboards.

  Returns tier counts, max depth, and total edit jobs across all sample specs.
  """
  def collection_summary(job_specs) when is_list(job_specs) do
    edits =
      job_specs
      |> Enum.flat_map(fn spec -> Map.get(spec, :style_edits) || [] end)

    tier_counts =
      edits
      |> Enum.group_by(fn edit -> Map.get(edit, :tier) || 1 end)
      |> Enum.map(fn {tier, tier_edits} -> {tier, length(tier_edits)} end)
      |> Enum.sort_by(fn {tier, _count} -> tier end)
      |> Map.new()

    edits_per_avatar =
      job_specs
      |> Enum.map(fn spec -> length(Map.get(spec, :style_edits) || []) end)
      |> case do
        [] -> 0
        counts -> Enum.max(counts)
      end

    %{
      total_edits: length(edits),
      max_tier: tier_counts |> Map.keys() |> Enum.max(fn -> 0 end),
      tiers: tier_counts,
      edits_per_avatar: edits_per_avatar,
      jobs_per_avatar: 1 + edits_per_avatar
    }
  end

  def collection_summary(_job_specs),
    do: %{
      total_edits: 0,
      max_tier: 0,
      tiers: %{},
      edits_per_avatar: 0,
      jobs_per_avatar: 1,
      warnings: [],
      budget: nil
    }

  @warning_utilization 0.8
  @critical_utilization 0.95

  @doc """
  Adds quota utilization, remaining headroom, and near-cap warnings to a summary.

  Used by preview responses so automation UIs can surface soft limits before dispatch
  (mirrors cloud quota dashboards and CI matrix budget warnings).
  """
  def enrich_collection_summary(summary, total_jobs, opts) when is_map(summary) do
    max_jobs = Keyword.get(opts, :max_jobs, 100)
    max_tiers = Keyword.get(opts, :max_collection_tiers, @default_max_collection_tiers)
    max_edits = Keyword.get(opts, :max_edits_per_tier, @default_max_edits_per_tier)

    jobs_per_avatar = Map.get(summary, :jobs_per_avatar, 1)

    avatar_count =
      if jobs_per_avatar > 0 do
        div(total_jobs, jobs_per_avatar)
      else
        total_jobs
      end

    budget = %{
      max_jobs_per_batch: max_jobs,
      max_collection_tiers: max_tiers,
      max_edits_per_tier: max_edits,
      total_jobs: total_jobs,
      jobs_remaining: max(max_jobs - total_jobs, 0),
      jobs_per_avatar: jobs_per_avatar,
      avatar_count: avatar_count,
      utilization: utilization_ratio(total_jobs, max_jobs)
    }

    warnings =
      maybe_add_depth_warning([], summary.max_tier, max_tiers) ++
        tier_edit_warnings(summary.tiers, max_edits) ++
        maybe_add_batch_jobs_warning([], total_jobs, max_jobs)

    Map.merge(summary, %{warnings: warnings, budget: budget})
  end

  defp utilization_ratio(_value, 0), do: 0.0

  defp utilization_ratio(value, limit) when limit > 0 do
    Float.round(value / limit, 4)
  end

  defp maybe_add_depth_warning(warnings, max_tier, max_tiers) when max_tier > 0 do
    case quota_warning(:tier_depth_near_cap, "Collection tier depth", max_tier, max_tiers) do
      nil -> warnings
      warning -> warnings ++ [Map.put(warning, :tier, max_tier)]
    end
  end

  defp maybe_add_depth_warning(warnings, _max_tier, _max_tiers), do: warnings

  defp tier_edit_warnings(tiers, max_edits) when is_map(tiers) do
    tiers
    |> Enum.flat_map(fn {tier, count} ->
      case quota_warning(:tier_edits_near_cap, "Tier #{tier} edit volume", count, max_edits) do
        nil -> []
        warning -> [Map.put(warning, :tier, tier)]
      end
    end)
  end

  defp tier_edit_warnings(_tiers, _max_edits), do: []

  defp maybe_add_batch_jobs_warning(warnings, total_jobs, max_jobs) do
    case quota_warning(:batch_jobs_near_cap, "Batch job count", total_jobs, max_jobs) do
      nil -> warnings
      warning -> warnings ++ [warning]
    end
  end

  defp quota_warning(code, label, current, limit) when limit > 0 do
    utilization = current / limit

    cond do
      utilization >= @critical_utilization ->
        %{
          severity: "critical",
          code: code,
          message: "#{label} is at #{percent(utilization)} of the configured limit.",
          current: current,
          limit: limit,
          utilization: Float.round(utilization, 4)
        }

      utilization >= @warning_utilization ->
        %{
          severity: "warning",
          code: code,
          message: "#{label} is approaching the configured limit (#{current}/#{limit}).",
          current: current,
          limit: limit,
          utilization: Float.round(utilization, 4)
        }

      true ->
        nil
    end
  end

  defp quota_warning(_code, _label, _current, _limit), do: nil

  defp percent(ratio) when is_float(ratio) do
    "#{Float.round(ratio * 100, 1)}%"
  end

  @doc """
  Filters preview quota warnings by severity (`:all`, `:critical`, or `:none`).
  """
  def filter_collection_warnings(summary, :all), do: summary

  def filter_collection_warnings(summary, :none) do
    Map.put(summary, :warnings, [])
  end

  def filter_collection_warnings(summary, :critical) do
    warnings = Enum.filter(Map.get(summary, :warnings, []), &(&1.severity == "critical"))
    Map.put(summary, :warnings, warnings)
  end

  def filter_collection_warnings(summary, _severity), do: summary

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
           :ok <- validate_expanded_count(combinations, variants, recipe, opts) do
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
         :ok <- validate_avatar_collection_budget(count, recipe, opts),
         {:ok, prompts} <-
           AvatarBackend.PromptPlanner.generate(%{
             count: count,
             recipe: procedural_recipe_payload(recipe),
             max_prompt_chars: max_prompt_chars
           }),
         {:ok, prompts} <- normalize_procedural_prompts(prompts, count, max_prompt_chars) do
      model = map_get(recipe, "model", :model)
      reference_image = map_get(recipe, "referenceImage", :reference_image)

      prompts
      |> Enum.with_index(1)
      |> Enum.reduce_while({:ok, [], 0}, fn {prompt, index}, {:ok, acc, built_jobs} ->
        context = procedural_context(prompt, index, recipe)

        with :ok <- validate_incremental_collection_budget(built_jobs, recipe, opts),
             {:ok, style_edits} <- expand_style_edits(recipe, context, opts),
             {:ok, job} <-
               attach_recipe_rarity(
                 %{prompt: prompt, model: model, reference_image: reference_image, style_edits: style_edits},
                 recipe
               ) do
          {:cont, {:ok, [job | acc], built_jobs + 1 + length(style_edits)}}
        else
          {:error, reason} ->
            {:halt, {:error, reason}}
        end
      end)
      |> case do
        {:ok, jobs, _built} -> {:ok, Enum.reverse(jobs)}
        error -> error
      end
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

  defp validate_expanded_count(combinations, variants, recipe, opts) do
    avatar_count = length(combinations) * variants

    cond do
      avatar_count == 0 -> {:error, :empty_batch}
      true -> validate_avatar_collection_budget(avatar_count, recipe, opts)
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

  defp validate_template_variables(template, variables, include_rows),
    do: validate_template_variables(template, variables, include_rows, %{})

  defp validate_template_variables(template, variables, include_rows, context) do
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
      |> MapSet.put("styleVariant")
      |> MapSet.put("styleIndex")
      |> MapSet.put("sourceIndex")
      |> MapSet.union(MapSet.new(Map.keys(context)))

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
    total_jobs = expanded_job_count(jobs)

    cond do
      jobs == [] -> {:error, :empty_batch}
      total_jobs > Keyword.get(opts, :max_jobs, 100) -> {:error, :too_many_jobs}
      true -> {:ok, jobs}
    end
  end

  defp limit_total(error, _opts), do: error

  defp expanded_job_count(jobs) do
    Enum.reduce(jobs, 0, fn job, count -> count + 1 + length(Map.get(job, :style_edits, [])) end)
  end

  defp build_jobs(template, combinations, variants, recipe, opts) do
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
             recipe,
             opts,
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
         recipe,
         opts,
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
        context =
          generated
          |> Map.put("basePrompt", prompt)
          |> Map.put("prompt", prompt)
          |> enrich_collection_context(recipe)

        with {:ok, style_edits} <- expand_style_edits(recipe, context, opts),
             {:ok, job} <-
               attach_recipe_rarity(
                 %{prompt: prompt, model: model, reference_image: reference_image, style_edits: style_edits},
                 recipe
               ) do
          {:ok, job}
        end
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

  defp expand_style_edits(recipe, context, opts) do
    enriched = enrich_collection_context(context, recipe)

    cond do
      conflicting_collection_config?(recipe) ->
        {:error, :invalid_collection_tiers}

      is_list(collection_tiers(recipe)) ->
        tiers = collection_tiers(recipe)

        with :ok <- validate_avatar_collection_budget(1, recipe, opts) do
          expand_collection_tiers(recipe, tiers, enriched, opts)
        end

      true ->
        with :ok <- validate_avatar_collection_budget(1, recipe, opts) do
          expand_flat_style_edits(recipe, enriched, opts)
        end
    end
  end

  defp expand_flat_style_edits(recipe, context, opts) do
    recipe
    |> style_edit_sources()
    |> Enum.with_index(1)
    |> Enum.reduce_while({:ok, []}, fn {source, source_index}, {:ok, acc} ->
      case expand_style_edit_source(source, source_index, context, recipe, opts) do
        {:ok, edits} ->
          tagged = tag_style_edits(edits, nil)
          {:cont, {:ok, acc ++ tagged}}

        {:error, reason} ->
          {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, edits} -> validate_style_edit_ids(edits)
      error -> error
    end
  end

  defp collection_tiers(recipe) do
    first_present(recipe, [
      {"collectionTiers", :collection_tiers},
      {"styleEditTiers", :style_edit_tiers},
      {"editTiers", :edit_tiers}
    ])
  end

  defp expand_collection_tiers(recipe, tiers, base_context, opts) do
    with {:ok, tier_plans} <- normalize_collection_tiers(tiers, opts) do
      tier_plans
      |> Enum.reduce_while({:ok, %{}, []}, fn tier_plan, {:ok, tier_map, all_edits} ->
        parent_edits = tier_parent_edits(tier_plan, tier_map, base_context)

        cond do
          tier_plan.parent_tier != nil and parent_edits == [] ->
            {:halt, {:error, :invalid_collection_tiers}}

          true ->
            case expand_tier_for_parents(recipe, tier_plan, base_context, parent_edits, opts) do
              {:ok, edits} ->
                {:cont, {:ok, Map.put(tier_map, tier_plan.tier, edits), all_edits ++ edits}}

              {:error, reason} ->
                {:halt, {:error, reason}}
            end
        end
      end)
      |> case do
        {:ok, _, all_edits} ->
          with :ok <- validate_tier_edit_volume(all_edits, opts) do
            validate_style_edit_ids(all_edits)
          end

        error ->
          error
      end
    end
  end

  defp tier_parent_edits(%{tier: 1, parent_tier: nil}, _tier_map, base_context) do
    [
      %{
        id: nil,
        prompt: Map.get(base_context, "basePrompt") || Map.get(base_context, "prompt"),
        parent_style_id: nil
      }
    ]
  end

  defp tier_parent_edits(%{parent_tier: parent_tier}, tier_map, _base_context) do
    Map.get(tier_map, parent_tier, [])
  end

  defp expand_tier_for_parents(recipe, tier_plan, base_context, parent_edits, opts) do
    Enum.reduce_while(parent_edits, {:ok, []}, fn parent_edit, {:ok, acc} ->
      parent_style_id = parent_edit.id
      parent_prompt = parent_edit.prompt || Map.get(base_context, "basePrompt")

      tier_context =
        base_context
        |> Map.put("parentStyleId", parent_style_id || "")
        |> Map.put("parentPrompt", parent_prompt || "")
        |> Map.put("tier", Integer.to_string(tier_plan.tier))
        |> Map.put("depth", Integer.to_string(tier_plan.tier))

      case expand_tier_sources(
             tier_plan.recipe,
             tier_context,
             parent_style_id,
             recipe,
             acc,
             tier_plan.tier,
             opts
           ) do
        {:ok, edits} -> {:cont, {:ok, acc ++ edits}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
  end

  defp expand_tier_sources(tier_recipe, context, parent_style_id, parent_recipe, existing_edits, tier, opts) do
    tier_recipe
    |> style_edit_sources()
    |> case do
      [] ->
        {:error, :invalid_collection_tiers}

      sources ->
        sources
        |> Enum.with_index(1)
        |> Enum.reduce_while({:ok, []}, fn {source, source_index}, {:ok, acc} ->
          opts = Keyword.put(opts, :existing_edits, existing_edits ++ acc)

          case expand_style_edit_source(source, source_index, context, parent_recipe, opts) do
            {:ok, edits} ->
              tagged = tag_style_edits(edits, parent_style_id, tier)
              {:cont, {:ok, acc ++ tagged}}

            {:error, reason} ->
              {:halt, {:error, reason}}
          end
        end)
    end
  end

  defp tag_style_edits(edits, parent_style_id, tier \\ nil) do
    Enum.map(edits, fn edit ->
      edit
      |> Map.put(:prompt, anchor_chained_static_prompt(edit.prompt, tier, parent_style_id))
      |> Map.put(:id, disambiguate_style_edit_id(maybe_prefix_tier_style_id(edit.id, tier), parent_style_id, tier))
      |> Map.put(:parent_style_id, parent_style_id)
      |> put_optional_field(:tier, tier)
      |> put_optional_field(:gacha_tier, Map.get(edit, :gacha_tier))
    end)
  end

  defp attach_recipe_rarity(job, recipe) do
    with {:ok, features} <- GachaRarity.normalize_features(GachaRarity.rarity_features_from(recipe)),
         {:ok, gacha_tier} <-
           GachaRarity.normalize_tier(Map.get(recipe, "gachaTier") || Map.get(recipe, :gacha_tier)) do
      {:ok,
       job
       |> put_optional_field(:rarity_features, features)
       |> put_optional_field(:gacha_tier, gacha_tier)}
    end
  end

  defp disambiguate_style_edit_id(id, parent_style_id, tier)
       when is_binary(parent_style_id) and parent_style_id != "" and is_integer(tier) and tier > 1 do
    suffix = "__" <> parent_style_id

    cond do
      String.contains?(id, parent_style_id) ->
        id

      String.ends_with?(id, suffix) ->
        id

      byte_size(id <> suffix) > 80 ->
        trim = 80 - byte_size(suffix)
        String.slice(id, 0, trim) <> suffix

      true ->
        id <> suffix
    end
  end

  defp disambiguate_style_edit_id(id, _parent_style_id, _tier), do: id

  defp anchor_chained_static_prompt(prompt, tier, parent_style_id)
       when is_integer(tier) and tier > 1 and is_binary(parent_style_id) and parent_style_id != "" do
    anchor_style_edit_prompt(prompt, %{
      "tier" => Integer.to_string(tier),
      "parentPrompt" => "parent styled result"
    })
  end

  defp anchor_chained_static_prompt(prompt, _tier, _parent_style_id), do: prompt

  defp put_optional_field(map, _key, nil), do: map
  defp put_optional_field(map, key, value), do: Map.put(map, key, value)

  defp maybe_prefix_tier_style_id(id, nil), do: id

  defp maybe_prefix_tier_style_id(id, tier) when is_integer(tier) do
    prefix = "t#{tier}_"
    tier_marker = "_t#{tier}_"

    cond do
      String.starts_with?(id, prefix) -> id
      String.contains?(id, tier_marker) -> id
      byte_size(prefix <> id) > 80 -> id
      true -> prefix <> id
    end
  end

  defp normalize_collection_tiers(tiers, opts) when is_list(tiers) do
    tiers
    |> Enum.reduce_while({:ok, []}, fn tier, {:ok, acc} ->
      case normalize_collection_tier(tier) do
        {:ok, plan} -> {:cont, {:ok, [plan | acc]}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, plans} ->
        sorted = Enum.sort_by(Enum.reverse(plans), & &1.tier)
        validate_tier_chain(sorted, opts)

      error ->
        error
    end
  end

  defp normalize_collection_tiers(_tiers, _opts), do: {:error, :invalid_collection_tiers}

  defp normalize_collection_tier(tier) when is_map(tier) do
    tier_num =
      map_get(tier, "tier", :tier) ||
        map_get(tier, "depth", :depth)

    parent_tier =
      map_get(tier, "parentTier", :parent_tier) ||
        map_get(tier, "parent", :parent)

    with {:ok, tier_num} <- normalize_tier_number(tier_num),
         {:ok, parent_tier} <- normalize_optional_tier_number(parent_tier) do
      cond do
        tier_num == 1 and not is_nil(parent_tier) ->
          {:error, :invalid_collection_tiers}

        tier_num > 1 and (is_nil(parent_tier) or parent_tier >= tier_num) ->
          {:error, :invalid_collection_tiers}

        true ->
          {:ok, %{tier: tier_num, parent_tier: parent_tier, recipe: tier}}
      end
    end
  end

  defp normalize_collection_tier(_tier), do: {:error, :invalid_collection_tiers}

  defp normalize_tier_number(value) when is_integer(value) and value > 0, do: {:ok, value}

  defp normalize_tier_number(value) when is_binary(value) do
    case Integer.parse(String.trim(value)) do
      {int, ""} when int > 0 -> {:ok, int}
      _ -> {:error, :invalid_collection_tiers}
    end
  end

  defp normalize_tier_number(nil), do: {:error, :invalid_collection_tiers}
  defp normalize_tier_number(_value), do: {:error, :invalid_collection_tiers}

  defp normalize_optional_tier_number(nil), do: {:ok, nil}

  defp normalize_optional_tier_number(value) when is_integer(value) and value > 0,
    do: {:ok, value}

  defp normalize_optional_tier_number(value) when is_binary(value) do
    case Integer.parse(String.trim(value)) do
      {int, ""} when int > 0 -> {:ok, int}
      _ -> {:error, :invalid_collection_tiers}
    end
  end

  defp normalize_optional_tier_number(_value), do: {:error, :invalid_collection_tiers}

  defp validate_tier_chain([], _opts), do: {:ok, []}

  defp validate_tier_chain(plans, opts) do
    tiers = Enum.map(plans, & &1.tier)

    cond do
      length(tiers) != length(Enum.uniq(tiers)) ->
        {:error, :invalid_collection_tiers}

      hd(plans).tier != 1 ->
        {:error, :invalid_collection_tiers}

      not tier_numbers_contiguous?(tiers) ->
        {:error, :invalid_collection_tiers}

      Enum.any?(plans, fn plan ->
        plan.tier > 1 and plan.parent_tier not in tiers
      end) ->
        {:error, :invalid_collection_tiers}

      true ->
        validate_tier_depth(plans, opts)
    end
  end

  defp tier_numbers_contiguous?(tiers) do
    sorted = Enum.sort(tiers)
    sorted == Enum.to_list(1..length(sorted))
  end

  defp validate_tier_depth(plans, opts) do
    tiers = Enum.map(plans, & &1.tier)
    max_tier = Enum.max(tiers, fn -> 0 end)
    max_allowed = Keyword.get(opts, :max_collection_tiers, @default_max_collection_tiers)

    cond do
      length(plans) > max_allowed ->
        {:error, :invalid_collection_tiers}

      max_tier > max_allowed ->
        {:error, :invalid_collection_tiers}

      true ->
        {:ok, plans}
    end
  end

  defp validate_incremental_collection_budget(built_jobs, recipe, opts) do
    max_jobs = Keyword.get(opts, :max_jobs, 100)

    with {:ok, edits_per_avatar} <- estimate_recipe_style_edit_count(recipe, opts) do
      if built_jobs + 1 + edits_per_avatar > max_jobs do
        {:error, :too_many_jobs}
      else
        :ok
      end
    end
  end

  defp validate_tier_edit_volume(edits, opts) do
    max_edits = Keyword.get(opts, :max_edits_per_tier, @default_max_edits_per_tier)

    over_limit? =
      edits
      |> Enum.group_by(fn edit -> Map.get(edit, :tier) || 1 end)
      |> Enum.any?(fn {_tier, tier_edits} ->
        length(tier_edits) > max_edits
      end)

    if over_limit? do
      {:error, :invalid_collection_tiers}
    else
      :ok
    end
  end

  defp enrich_collection_context(context, recipe) when is_map(context) do
    metadata =
      [
        {"brief", :brief},
        {"style", :style},
        {"composition", :composition},
        {"flow", :flow},
        {"mood", :mood},
        {"objective", :objective},
        {"subject", :subject},
        {"audience", :audience},
        {"constraints", :constraints}
      ]
      |> Enum.reduce(%{}, fn {string_key, atom_key}, acc ->
        case map_get(recipe, string_key, atom_key) do
          nil -> acc
          value -> Map.put(acc, string_key, value)
        end
      end)

    seed =
      collection_seed(
        Map.get(context, "basePrompt") || Map.get(context, "prompt") || "",
        Map.get(context, "index") || "1"
      )

    context
    |> Map.merge(metadata)
    |> Map.put_new("collectionSeed", seed)
  end

  defp enrich_collection_context(context, _recipe), do: context

  defp collection_seed(prompt, index) do
    :crypto.hash(:sha256, "#{prompt}:#{index}")
    |> Base.encode16(case: :lower)
    |> String.slice(0, 12)
  end

  defp conflicting_collection_config?(recipe) do
    is_list(collection_tiers(recipe)) and top_level_style_expansion?(recipe)
  end

  defp top_level_style_expansion?(recipe) do
    direct_style_edit_sources(recipe) != [] or
      style_edit_recipe_sources(recipe) != [] or
      procedural_style_edit_sources(recipe) != []
  end

  defp validate_avatar_collection_budget(avatar_count, recipe, opts) when is_integer(avatar_count) do
    max_jobs = Keyword.get(opts, :max_jobs, 100)

    with {:ok, edits_per_avatar} <- estimate_recipe_style_edit_count(recipe, opts) do
      total_jobs = avatar_count * (1 + edits_per_avatar)

      if total_jobs > max_jobs do
        {:error, :too_many_jobs}
      else
        :ok
      end
    end
  end

  defp estimate_recipe_style_edit_count(recipe, opts) do
    case collection_tiers(recipe) do
      tiers when is_list(tiers) -> estimate_collection_tiers_edit_count(tiers, opts)
      _ -> estimate_flat_style_edit_count(recipe, opts)
    end
  end

  defp estimate_flat_style_edit_count(recipe, opts) do
    recipe
    |> style_edit_sources()
    |> estimate_style_edit_sources_count(recipe, opts)
  end

  defp estimate_collection_tiers_edit_count(tiers, opts) do
    with {:ok, tier_plans} <- normalize_collection_tiers(tiers, opts) do
      tier_plans
      |> Enum.reduce_while({:ok, {0, 0}}, fn plan, {:ok, {parent_count, total}} ->
        case estimate_tier_edit_count(plan.recipe, opts) do
          {:ok, per_parent} when per_parent > 0 ->
            if plan.tier == 1 do
              {:cont, {:ok, {per_parent, total + per_parent}}}
            else
              tier_total = parent_count * per_parent
              {:cont, {:ok, {tier_total, total + tier_total}}}
            end

          {:ok, 0} ->
            {:halt, {:error, :invalid_collection_tiers}}

          {:error, reason} ->
            {:halt, {:error, reason}}
        end
      end)
      |> case do
        {:ok, {_leaf, total}} -> {:ok, total}
        error -> error
      end
    end
  end

  defp estimate_tier_edit_count(tier_recipe, opts) do
    tier_recipe
    |> style_edit_sources()
    |> case do
      [] -> {:error, :invalid_collection_tiers}
      sources -> estimate_style_edit_sources_count(sources, tier_recipe, opts)
    end
  end

  defp estimate_style_edit_sources_count(sources, recipe, opts) do
    Enum.reduce_while(sources, {:ok, 0}, fn source, {:ok, acc} ->
      case estimate_style_edit_source_count(source, recipe, opts) do
        {:ok, count} -> {:cont, {:ok, acc + count}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
  end

  defp estimate_style_edit_source_count({:static, edits}, _recipe, _opts) when is_list(edits),
    do: {:ok, length(edits)}

  defp estimate_style_edit_source_count({:static, _edits}, _recipe, _opts),
    do: {:error, :invalid_style_edits}

  defp estimate_style_edit_source_count({:recipe, :invalid}, _recipe, _opts),
    do: {:error, :invalid_generation_program}

  defp estimate_style_edit_source_count({:recipe, recipe}, _recipe, opts),
    do: estimate_style_edit_recipe_count(recipe, opts)

  defp estimate_style_edit_source_count({:set, set}, _recipe, opts),
    do: estimate_style_edit_set_count(set, opts)

  defp estimate_style_edit_source_count({:procedural, plan}, _recipe, _opts) do
    case normalize_procedural_style_count(procedural_style_plan(plan)) do
      {:ok, count} -> {:ok, count}
      {:error, reason} -> {:error, reason}
    end
  end

  defp estimate_style_edit_recipe_count(recipe, _opts) when is_map(recipe) do
    with {:ok, variables} <- normalize_variables(variable_source(recipe)),
         {:ok, variants} <- normalize_variants(variant_count(recipe)),
         {:ok, strategy} <- normalize_matrix_strategy(recipe),
         {:ok, include_rows} <- normalize_matrix_rows(matrix_rows(recipe, "include", :include)),
         {:ok, exclude_rows} <- normalize_matrix_rows(matrix_rows(recipe, "exclude", :exclude)),
         {:ok, combinations} <- variable_combinations(variables, strategy),
         combinations <- apply_matrix_rows(combinations, include_rows, exclude_rows) do
      {:ok, max(length(combinations) * variants, 0)}
    else
      {:error, reason} -> {:error, reason}
      _ -> {:error, :invalid_style_edits}
    end
  end

  defp estimate_style_edit_recipe_count(_recipe, _opts), do: {:error, :invalid_style_edits}

  defp estimate_style_edit_set_count(set, opts) when is_map(set) do
    defaults =
      first_present(set, [{"defaults", :defaults}, {"editDefaults", :edit_defaults}]) || %{}

    recipes = map_get(set, "recipes", :recipes)

    if is_list(recipes) do
      Enum.reduce_while(recipes, {:ok, 0}, fn recipe, {:ok, acc} ->
        with {:ok, recipe} <- apply_defaults(recipe, defaults),
             {:ok, count} <- estimate_style_edit_recipe_count(recipe, opts) do
          {:cont, {:ok, acc + count}}
        else
          {:error, reason} -> {:halt, {:error, reason}}
        end
      end)
    else
      {:error, :invalid_generation_program}
    end
  end

  defp estimate_style_edit_set_count(_set, _opts), do: {:error, :invalid_generation_program}

  defp style_edit_sources(recipe) do
    direct_style_edit_sources(recipe) ++
      nested_style_edit_sources(recipe) ++
      style_edit_recipe_sources(recipe) ++
      nested_style_edit_recipe_sources(recipe) ++
      procedural_style_edit_sources(recipe) ++
      nested_procedural_style_edit_sources(recipe)
  end

  defp direct_style_edit_sources(recipe) do
    [
      static_source(map_get(recipe, "styleEdits", :style_edits)),
      static_source(map_get(recipe, "edits", :edits))
    ]
    |> Enum.reject(&is_nil/1)
  end

  defp nested_style_edit_sources(recipe) do
    recipe
    |> nested_generation_maps()
    |> Enum.flat_map(&direct_style_edit_sources/1)
  end

  defp static_source(nil), do: nil
  defp static_source(edits), do: {:static, edits}

  defp style_edit_recipe_sources(recipe) do
    single_sources(recipe, [
      {"styleEditRecipe", :style_edit_recipe},
      {"editRecipe", :edit_recipe}
    ]) ++
      list_sources(recipe, [
        {"styleEditRecipes", :style_edit_recipes},
        {"editRecipes", :edit_recipes}
      ]) ++
      set_sources(recipe, [
        {"styleEditSet", :style_edit_set},
        {"editSet", :edit_set}
      ])
  end

  defp nested_style_edit_recipe_sources(recipe) do
    recipe
    |> nested_generation_maps()
    |> Enum.flat_map(&style_edit_recipe_sources/1)
  end

  defp procedural_style_edit_sources(recipe) do
    [
      procedural_source(
        first_present(recipe, [{"proceduralStyleEdits", :procedural_style_edits}])
      ),
      procedural_source(first_present(recipe, [{"proceduralEdits", :procedural_edits}])),
      procedural_source(first_present(recipe, [{"styleEditGenerator", :style_edit_generator}])),
      procedural_source(first_present(recipe, [{"editGenerator", :edit_generator}]))
    ]
    |> Enum.reject(&is_nil/1)
  end

  defp nested_procedural_style_edit_sources(recipe) do
    recipe
    |> nested_generation_maps()
    |> Enum.flat_map(&procedural_style_edit_sources/1)
  end

  defp procedural_source(nil), do: nil
  defp procedural_source(plan), do: {:procedural, plan}

  defp single_sources(recipe, keys) do
    case first_present(recipe, keys) do
      nil -> []
      source -> [{:recipe, source}]
    end
  end

  defp list_sources(recipe, keys) do
    case first_present(recipe, keys) do
      nil -> []
      sources when is_list(sources) -> Enum.map(sources, &{:recipe, &1})
      _other -> [{:recipe, :invalid}]
    end
  end

  defp set_sources(recipe, keys) do
    case first_present(recipe, keys) do
      nil -> []
      set -> [{:set, set}]
    end
  end

  defp nested_generation_maps(recipe) do
    [
      map_get(recipe, "procedural", :procedural),
      map_get(recipe, "promptGenerator", :prompt_generator)
    ]
    |> Enum.filter(&is_map/1)
  end

  defp expand_style_edit_source({:static, edits}, _source_index, context, _parent, opts) do
    expand_static_style_edits(edits, context, opts)
  end

  defp expand_style_edit_source({:recipe, recipe}, source_index, context, _parent, opts) do
    expand_style_edit_recipe(recipe, %{}, source_index, context, opts)
  end

  defp expand_style_edit_source({:set, set}, source_index, context, _parent, opts) do
    expand_style_edit_set(set, source_index, context, opts)
  end

  defp expand_style_edit_source({:procedural, plan}, source_index, context, parent, opts) do
    expand_procedural_style_edits(plan, source_index, context, parent, opts)
  end

  defp expand_static_style_edits(edits, context, opts) when is_list(edits) do
    edits
    |> Enum.with_index(1)
    |> Enum.reduce_while({:ok, []}, fn {edit, index}, {:ok, acc} ->
      values = Map.put(context, "styleIndex", Integer.to_string(index))

      case build_static_style_edit(edit, values, opts) do
        {:ok, edit} -> {:cont, {:ok, [edit | acc]}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, edits} -> {:ok, Enum.reverse(edits)}
      error -> error
    end
  end

  defp expand_static_style_edits(_edits, _context, _opts), do: {:error, :invalid_style_edits}

  defp build_static_style_edit(edit, values, opts) when is_map(edit) do
    id = map_get(edit, "id", :id)
    model = map_get(edit, "model", :model)

    with {:ok, id} <- render_style_edit_id(id, values),
         {:ok, template} <- normalize_template(edit, opts),
         :ok <- validate_template_variables(template, [], [], values),
         {:ok, prompt} <- render_style_edit_prompt(template, values, opts),
         {:ok, built} <-
           GachaRarity.put_edit_tier(
             %{
               id: id,
               prompt: anchor_style_edit_prompt(prompt, values),
               model: model
             },
             edit
           ) do
      {:ok, built}
    else
      {:error, :missing_prompt_template} -> {:error, :invalid_style_edits}
      {:error, reason} -> {:error, reason}
    end
  end

  defp build_static_style_edit(_edit, _values, _opts), do: {:error, :invalid_style_edits}

  defp expand_style_edit_set(set, source_index, context, opts) when is_map(set) do
    defaults =
      first_present(set, [{"defaults", :defaults}, {"editDefaults", :edit_defaults}]) || %{}

    recipes = map_get(set, "recipes", :recipes)

    cond do
      !is_map(defaults) ->
        {:error, :invalid_generation_program}

      !is_list(recipes) ->
        {:error, :invalid_generation_program}

      true ->
        recipes
        |> Enum.with_index(1)
        |> Enum.reduce_while({:ok, []}, fn {recipe, index}, {:ok, acc} ->
          with {:ok, edits} <-
                 expand_style_edit_recipe(
                   recipe,
                   defaults,
                   source_index + index - 1,
                   context,
                   opts
                 ) do
            {:cont, {:ok, acc ++ edits}}
          else
            {:error, reason} -> {:halt, {:error, reason}}
          end
        end)
    end
  end

  defp expand_style_edit_set(_set, _source_index, _context, _opts),
    do: {:error, :invalid_generation_program}

  defp expand_style_edit_recipe(recipe, defaults, source_index, context, opts)
       when is_map(recipe) do
    with {:ok, recipe} <- apply_defaults(recipe, defaults),
         {:ok, template} <- normalize_template(recipe, opts),
         {:ok, id_template} <- normalize_style_edit_id_template(recipe, source_index),
         {:ok, variables} <- normalize_variables(variable_source(recipe)),
         {:ok, variants} <- normalize_variants(variant_count(recipe)),
         {:ok, strategy} <- normalize_matrix_strategy(recipe),
         {:ok, include_rows} <- normalize_matrix_rows(matrix_rows(recipe, "include", :include)),
         {:ok, exclude_rows} <- normalize_matrix_rows(matrix_rows(recipe, "exclude", :exclude)),
         :ok <- validate_dimensions(variables, opts),
         :ok <- validate_matrix_rows(include_rows, exclude_rows, opts),
         :ok <- validate_template_variables(template, variables, include_rows, context),
         :ok <- validate_template_variables(id_template, variables, include_rows, context),
         {:ok, combinations} <- variable_combinations(variables, strategy),
         combinations <- apply_matrix_rows(combinations, include_rows, exclude_rows),
         :ok <- validate_expanded_count(combinations, variants, opts) do
      build_style_edit_jobs(
        template,
        id_template,
        combinations,
        variants,
        recipe,
        source_index,
        context,
        opts
      )
    else
      {:error, :missing_prompt_template} -> {:error, :invalid_style_edits}
      {:error, reason} -> {:error, reason}
    end
  end

  defp expand_style_edit_recipe(_recipe, _defaults, _source_index, _context, _opts),
    do: {:error, :invalid_generation_program}

  defp build_style_edit_jobs(
         template,
         id_template,
         combinations,
         variants,
         recipe,
         source_index,
         context,
         opts
       ) do
    model = map_get(recipe, "model", :model)

    combinations
    |> Enum.flat_map(fn combination ->
      Enum.map(1..variants, fn variant -> {combination, variant} end)
    end)
    |> Enum.with_index(1)
    |> Enum.reduce_while({:ok, []}, fn {{combination, variant}, index}, {:ok, acc} ->
      values =
        context
        |> Map.merge(combination)
        |> Map.put("sourceIndex", Integer.to_string(source_index))
        |> Map.put("styleVariant", Integer.to_string(variant))
        |> Map.put("styleIndex", Integer.to_string(index))

      with {:ok, id} <- render_style_edit_id(id_template, values),
           {:ok, prompt} <- render_style_edit_prompt(template, values, opts),
           {:ok, built} <-
             GachaRarity.put_edit_tier(
               %{
                 id: id,
                 prompt: anchor_style_edit_prompt(prompt, values),
                 model: model
               },
               recipe
             ) do
        {:cont, {:ok, [built | acc]}}
      else
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, edits} -> {:ok, Enum.reverse(edits)}
      error -> error
    end
  end

  defp normalize_style_edit_id_template(recipe, source_index) do
    template =
      map_get(recipe, "idTemplate", :id_template) ||
        map_get(recipe, "styleIdTemplate", :style_id_template) ||
        map_get(recipe, "id", :id) ||
        map_get(recipe, "styleId", :style_id) ||
        "style_#{source_index}_{{styleIndex}}"

    if is_binary(template) and String.trim(template) != "" do
      {:ok, String.trim(template)}
    else
      {:error, :invalid_style_edits}
    end
  end

  defp expand_procedural_style_edits(plan, source_index, context, parent, opts) do
    plan = procedural_style_plan(plan)
    max_prompt_chars = Keyword.get(opts, :max_prompt_chars, @default_max_prompt_chars)
    existing_edits = Keyword.get(opts, :existing_edits, [])

    with {:ok, count} <- normalize_procedural_style_count(plan),
         {:ok, prompts} <-
           AvatarBackend.PromptPlanner.generate(%{
             count: count,
             recipe:
               procedural_style_payload(plan, source_index, context, parent, existing_edits),
             max_prompt_chars: max_prompt_chars
           }),
         {:ok, prompts} <- normalize_procedural_prompts(prompts, count, max_prompt_chars) do
      model = map_get(plan, "model", :model)
      id_prefix = map_get(plan, "idPrefix", :id_prefix) || "procedural_style"
      tier = Map.get(context, "tier", "1")
      parent_id = Map.get(context, "parentStyleId", "")

      parent_suffix =
        if parent_id == "" or is_nil(parent_id), do: "", else: "_#{parent_id}"

      {:ok,
       prompts
       |> Enum.with_index(1)
       |> Enum.map(fn {prompt, index} ->
         %{
           id: "#{id_prefix}_t#{tier}#{parent_suffix}_#{source_index}_#{index}",
           prompt: prompt,
           model: model
         }
       end)}
    end
  end

  defp procedural_style_plan(plan) when is_map(plan), do: plan
  defp procedural_style_plan(true), do: %{}
  defp procedural_style_plan(_plan), do: :invalid

  defp normalize_procedural_style_count(plan) when is_map(plan) do
    source =
      first_present(plan, [
        {"count", :count},
        {"variants", :variants},
        {"edits", :edits},
        {"styles", :styles}
      ])

    normalize_variants(source || 3)
  end

  defp normalize_procedural_style_count(_plan), do: {:error, :invalid_style_edits}

  defp procedural_style_payload(plan, source_index, context, parent, existing_edits) do
    dimensions = map_get(plan, "dimensions", :dimensions)
    reference_parent = truthy?(map_get(plan, "referenceParent", :reference_parent))

    base_task =
      "Generate unique image edit prompts for one completed base avatar. Preserve identity, face, pose anchors, and composition unless the edit explicitly changes styling."

    task =
      if reference_parent and Map.get(context, "parentPrompt") not in [nil, ""] do
        base_task <>
          " Each edit must apply on top of the parent styled avatar described by parentPrompt, not restate the raw basePrompt alone."
      else
        base_task
      end

    plan
    |> Map.merge(%{
      "task" => task,
      "referenceParent" => reference_parent,
      "sourceIndex" => source_index,
      "basePrompt" => Map.get(context, "basePrompt"),
      "parentPrompt" => Map.get(context, "parentPrompt"),
      "parentStyleId" => Map.get(context, "parentStyleId"),
      "tier" => Map.get(context, "tier"),
      "depth" => Map.get(context, "depth"),
      "collectionSeed" => Map.get(context, "collectionSeed"),
      "baseContext" => context,
      "parentRecipe" => Map.drop(parent, ["referenceImage", :reference_image]),
      "existingEdits" =>
        Enum.map(existing_edits, fn edit ->
          %{"id" => edit.id, "prompt" => edit.prompt}
        end)
    })
    |> maybe_put("dimensions", dimensions)
  end

  defp maybe_put(map, _key, nil), do: map
  defp maybe_put(map, key, value), do: Map.put(map, key, value)

  defp render_style_edit_id(id, values) when is_binary(id) do
    rendered = render_template(String.trim(id), values)

    cond do
      Regex.match?(@placeholder, rendered) -> {:error, :unresolved_template_variables}
      Regex.match?(~r/^[a-zA-Z0-9_.-]{1,80}$/, rendered) -> {:ok, rendered}
      true -> {:error, :invalid_style_edits}
    end
  end

  defp render_style_edit_id(_id, _values), do: {:error, :invalid_style_edits}

  defp render_style_edit_prompt(template, values, opts) do
    prompt = render_template(template, values)
    max_prompt_chars = Keyword.get(opts, :max_prompt_chars, @default_max_prompt_chars)

    cond do
      Regex.match?(@placeholder, prompt) -> {:error, :unresolved_template_variables}
      byte_size(prompt) > max_prompt_chars -> {:error, :payload_too_large}
      String.trim(prompt) == "" -> {:error, :invalid_style_edits}
      true -> {:ok, prompt}
    end
  end

  defp validate_style_edit_ids(edits) do
    ids = Enum.map(edits, & &1.id)

    cond do
      length(ids) != length(Enum.uniq(ids)) ->
        {:error, :invalid_style_edits}

      true ->
        with :ok <- validate_style_edit_acyclic(edits) do
          validate_style_edit_parent_refs(edits)
        end
    end
  end

  defp validate_style_edit_acyclic(edits) do
    id_to_parent =
      Map.new(edits, fn edit -> {edit.id, Map.get(edit, :parent_style_id)} end)

    cyclic? =
      Enum.any?(edits, fn edit ->
        cycle?(edit.id, id_to_parent, MapSet.new([edit.id]))
      end)

    if cyclic? do
      {:error, :invalid_style_edits}
    else
      :ok
    end
  end

  defp cycle?(current, id_to_parent, visited) do
    case Map.get(id_to_parent, current) do
      nil ->
        false

      parent ->
        if MapSet.member?(visited, parent) do
          true
        else
          cycle?(parent, id_to_parent, MapSet.put(visited, parent))
        end
    end
  end

  defp validate_style_edit_parent_refs(edits) do
    id_set = MapSet.new(Enum.map(edits, & &1.id))

    invalid? =
      Enum.any?(edits, fn edit ->
        case Map.get(edit, :parent_style_id) do
          nil ->
            false

          parent_id ->
            parent_id == Map.get(edit, :id) or not MapSet.member?(id_set, parent_id)
        end
      end)

    if invalid? do
      {:error, :invalid_style_edits}
    else
      {:ok, edits}
    end
  end

  defp procedural_context(prompt, index, recipe) do
    context = %{
      "basePrompt" => prompt,
      "prompt" => prompt,
      "index" => Integer.to_string(index),
      "variant" => Integer.to_string(index),
      "collectionSeed" => collection_seed(prompt, index)
    }

    enrich_collection_context(context, recipe)
  end

  defp anchor_style_edit_prompt(prompt, values) when is_binary(prompt) do
    tier = Map.get(values, "tier")
    parent_prompt = Map.get(values, "parentPrompt")

    cond do
      tier in [nil, "", "1"] ->
        prompt

      parent_prompt in [nil, ""] ->
        prompt

      String.match?(prompt, ~r/preserv/i) ->
        prompt

      true ->
        String.trim(prompt <> " Preserve identity and composition from the parent styled result.")
    end
  end

  defp anchor_style_edit_prompt(prompt, _values), do: prompt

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
