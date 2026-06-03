# Creates a style-edit collection batch directly in the Elixir backend (no HTTP).
# Run from repo root:
#   cd backend && mix run ../scripts/trigger-collection-batch.exs

alias AvatarBackend.Batches

uid = System.get_env("FIREBASE_UID") || "collection-trigger-dev"

spec = %{
  "prompt" => System.get_env("COLLECTION_BASE_PROMPT") ||
                "Studio portrait of a cyberpunk street vendor, cinematic lighting",
  "model" => System.get_env("BATCH_MODEL") || "google/gemini-2.5-flash-image",
  "styleEdits" => [
    %{"id" => "neon_rim", "prompt" => "neon cyberpunk rim lighting, preserve face and pose"},
    %{"id" => "clay_texture", "prompt" => "soft pastel clay material, preserve identity"}
  ]
}

case Batches.create_batch(uid, [spec]) do
  {:ok, batch} ->
    jobs = Batches.list_jobs(batch.id)
    base = Enum.find(jobs, &(&1.kind == :base))
    edits = Enum.filter(jobs, &(&1.kind == :edit))

    IO.puts("\n=== Collection batch created ===")
    IO.puts("batch_id:       #{batch.id}")
    IO.puts("total_jobs:     #{batch.total_jobs}")
    IO.puts("collection_id:  #{base && base.collection_id}")
    IO.puts("base_job_id:    #{base && base.id}")
    IO.puts("style_edits:    #{length(edits)}")

    Enum.each(edits, fn job ->
      IO.puts("  - #{job.style_id} parent=#{job.parent_job_id} collection=#{job.collection_id}")
    end)

  {:error, reason} ->
    IO.puts(:stderr, "Failed: #{inspect(reason)}")
    System.halt(1)
end
