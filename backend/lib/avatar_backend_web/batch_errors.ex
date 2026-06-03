defmodule AvatarBackendWeb.BatchErrors do
  @moduledoc """
  Maps batch validation failures to structured API error payloads.
  """

  alias AvatarBackend.Batches

  @collection_errors [
    :invalid_collection_tiers,
    :too_many_jobs
  ]

  def render(conn, reason, fallback, limits \\ nil) do
    limits = limits || Batches.batch_limits()
    {status, code, message, details} = describe(reason, fallback, limits)
    json(conn, status, code, message, details)
  end

  defp describe(reason, fallback, limits) do
    case reason do
      :empty_batch ->
        {400, :empty_batch, "A batch must contain at least one job", %{}}

      :too_many_jobs ->
        {400, :batch_jobs_limit_exceeded, batch_jobs_limit_message(limits),
         batch_jobs_limit_details(limits)}

      :missing_prompt ->
        {400, :missing_prompt, "Every batch job must include a prompt", %{}}

      :invalid_model ->
        {400, :invalid_model, "Unsupported model", %{}}

      :invalid_job ->
        {400, :invalid_job, "Batch jobs must be objects with a prompt", %{}}

      :invalid_style_edits ->
        {400, :invalid_style_edits, style_edits_message(), style_edits_details()}

      :invalid_rarity_features ->
        {400, :invalid_rarity_features, rarity_features_message(), rarity_features_details()}

      :invalid_collection_tiers ->
        {400, :invalid_collection_tiers, collection_tiers_message(), collection_tiers_details(limits)}

      :invalid_generation_program ->
        {400, :invalid_generation_program, "Programmatic generation must be an object or list of objects",
         %{}}

      :missing_prompt_template ->
        {400, :missing_prompt_template, "Programmatic generation must include a promptTemplate", %{}}

      :invalid_prompt_parts ->
        {400, :invalid_prompt_parts,
         "Programmatic generation promptParts must contain strings or text objects", %{}}

      :invalid_variables ->
        {400, :invalid_variables, variables_message(), %{}}

      :invalid_variant_count ->
        {400, :invalid_variant_count, "Programmatic generation variants must be a positive integer", %{}}

      :invalid_matrix_strategy ->
        {400, :invalid_matrix_strategy, "Programmatic generation matrixStrategy must be cartesian or zip",
         %{}}

      :invalid_zip_variables ->
        {400, :invalid_zip_variables, "Programmatic generation zip variables must have the same number of values",
         %{}}

      :invalid_matrix_rows ->
        {400, :invalid_matrix_rows,
         "Programmatic generation include/exclude rows must be objects with scalar values", %{}}

      :too_many_matrix_rows ->
        {400, :too_many_matrix_rows, "Programmatic generation matrix rows exceed the configured limit", %{}}

      :invalid_procedural_request ->
        {400, :invalid_procedural_request, "Procedural generation must include a positive count", %{}}

      :invalid_procedural_prompt_response ->
        {400, :invalid_procedural_prompt_response, "Procedural prompt planner returned an invalid response",
         %{}}

      :procedural_prompt_count_mismatch ->
        {400, :procedural_prompt_count_mismatch,
         "Procedural prompt planner returned a different number of prompts than requested", %{}}

      :duplicate_procedural_prompts ->
        {400, :duplicate_procedural_prompts, "Procedural prompt planner returned duplicate prompts", %{}}

      {:procedural_prompt_planner_failed, _reason} ->
        {502, :procedural_prompt_planner_failed, "Procedural prompt planner failed", %{}}

      :too_many_variables ->
        {400, :too_many_variables, "Programmatic generation exceeds the configured variable limit", %{}}

      :too_many_variable_values ->
        {400, :too_many_variable_values, "Programmatic generation variable lists exceed the configured limit",
         %{}}

      :unresolved_template_variables ->
        {400, :unresolved_template_variables, unresolved_template_message(), %{}}

      :invalid_reference_image ->
        {400, :invalid_reference_image, "Reference image must be a URL or data URL", %{}}

      :invalid_webhook_url ->
        {400, :invalid_webhook_url, "webhookUrl must be an https URL", %{}}

      :payload_too_large ->
        {413, :payload_too_large, "Batch prompt is too large", %{}}

      :reference_image_too_large ->
        {413, :reference_image_too_large, "Reference image is too large for queued processing", %{}}

      {:reference_image_storage_failed, _reason} ->
        {502, :reference_image_storage_failed, "Could not store reference image", %{}}

      _ ->
        {500, :batch_error, fallback, %{}}
    end
  end

  defp json(conn, status, code, message, details) do
    payload =
      %{
        "error" => message,
        "errorCode" => Atom.to_string(code)
      }
      |> maybe_put_details(details)

    conn |> Plug.Conn.put_status(status) |> Phoenix.Controller.json(payload)
  end

  defp maybe_put_details(payload, details) when details == %{}, do: payload

  defp maybe_put_details(payload, details) do
    Map.put(payload, "details", stringify_details(details))
  end

  defp stringify_details(details) when is_map(details) do
    Map.new(details, fn {key, value} -> {to_string(key), value} end)
  end

  defp batch_jobs_limit_message(limits) do
    "Batch exceeds the maximum of #{limits.max_jobs_per_batch} jobs"
  end

  defp batch_jobs_limit_details(limits) do
    %{
      limit: limits.max_jobs_per_batch,
      limits: limit_snapshot(limits)
    }
  end

  defp collection_tiers_message do
    "Collection tiers must be contiguous from tier 1, stay within configured depth/edit limits, and reference valid parent tiers"
  end

  defp collection_tiers_details(limits) do
    %{
      limits: limit_snapshot(limits),
      rules: [
        "tier numbers must be contiguous starting at 1",
        "parentStyleId references must be acyclic",
        "each tier must stay within maxEditsPerTier after expansion"
      ]
    }
  end

  defp style_edits_message do
    "Style edits must include stable ids and prompts; parentStyleId must reference another edit in the same collection tree"
  end

  defp style_edits_details do
    %{
      rules: [
        "ids must be unique within each avatar collection",
        "parentStyleId cannot reference itself",
        "parentStyleId references must not form cycles"
      ]
    }
  end

  defp rarity_features_message do
    "Rarity features must use gacha tiers ur, ssr, sr, or r on jobs and style edits"
  end

  defp rarity_features_details do
    %{
      validTiers: AvatarBackend.Batches.GachaRarity.tiers(),
      rules: [
        "base jobs default to ur when omitted",
        "variant tiers can be listed in rarityFeatures.variantTiers",
        "per-edit overrides use gachaTier or rarityFeatures.byStyleId"
      ]
    }
  end

  defp variables_message do
    "Programmatic generation variables must be strings, numbers, booleans, or non-empty lists of those values"
  end

  defp unresolved_template_message do
    "Programmatic generation templates reference variables that are not defined in the recipe"
  end

  defp limit_snapshot(limits) do
    %{
      maxJobsPerBatch: limits.max_jobs_per_batch,
      maxCollectionTiers: limits.max_collection_tiers,
      maxEditsPerTier: limits.max_edits_per_tier,
      subscriptionTier: Map.get(limits, :subscription_tier, "free")
    }
  end

  def collection_error?(reason), do: reason in @collection_errors
end
