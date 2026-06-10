defmodule AvatarBackendWeb.HomeLive do
  use AvatarBackendWeb, :live_view

  alias AvatarBackend.{Avatar, Batches}

  @impl true
  def mount(_params, _session, socket) do
    limits = Batches.batch_limits_for_user(socket.assigns.user_id)

    {:ok,
     socket
     |> assign(
       page_title: "Avatar Forge",
       prompt: "",
       batch_prompts: "",
       generating: false,
       creating_batch: false,
       image_url: nil,
       error: nil,
       limits: limits
     )}
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div>
      <h1>Avatar Forge</h1>
      <p class="lead">
        Generate a single avatar or queue a batch. Progress updates stream in real time on the batch page.
      </p>

      <section class="panel">
        <h2>Single avatar</h2>
        <form phx-submit="generate" id="generate-form">
          <label for="prompt">Prompt</label>
          <textarea
            id="prompt"
            name="prompt"
            rows="4"
            placeholder="Studio portrait, cinematic lighting"
            disabled={@generating}
          >{@prompt}</textarea>
          <div class="actions">
            <.button type="submit" disabled={@generating}>
              {if @generating, do: "Generating…", else: "Generate"}
            </.button>
          </div>
        </form>

        <p :if={@error} class="error-text">{@error}</p>

        <div :if={@image_url} class="preview">
          <img src={@image_url} alt="Generated avatar" />
        </div>
      </section>

      <section class="panel">
        <h2>Batch</h2>
        <p class="lead" style="margin-bottom: 1rem;">
          One prompt per line. Max {@limits.max_jobs_per_batch} jobs per batch.
        </p>
        <form phx-submit="create_batch" id="batch-form">
          <label for="batch_prompts">Prompts</label>
          <textarea
            id="batch_prompts"
            name="batch_prompts"
            rows="6"
            placeholder={"Neon cyberpunk portrait\nClay sculpture style\nWatercolor fantasy"}
            disabled={@creating_batch}
          >{@batch_prompts}</textarea>
          <div class="actions">
            <.button type="submit" disabled={@creating_batch}>
              {if @creating_batch, do: "Creating…", else: "Create batch"}
            </.button>
          </div>
        </form>
      </section>
    </div>
    """
  end

  @impl true
  def handle_event("generate", %{"prompt" => prompt}, socket) do
    prompt = String.trim(prompt)

    if prompt == "" do
      {:noreply, put_flash(socket, :error, "Prompt is required")}
    else
      request_id = random_request_id()
      idempotency_key = "lv:" <> request_id
      uid = socket.assigns.user_id
      parent = self()

      Task.start(fn ->
        {status, body} =
          Avatar.generate(uid, nil, %{"prompt" => prompt}, idempotency_key, request_id)

        send(parent, {:generation_done, status, body})
      end)

      {:noreply,
       socket
       |> assign(generating: true, prompt: prompt, error: nil, image_url: nil)
       |> clear_flash()}
    end
  end

  @impl true
  def handle_event("create_batch", %{"batch_prompts" => raw}, socket) do
    prompts =
      raw
      |> String.split(~r/\R/, trim: true)
      |> Enum.map(&String.trim/1)
      |> Enum.reject(&(&1 == ""))

    cond do
      prompts == [] ->
        {:noreply, put_flash(socket, :error, "Add at least one prompt")}

      length(prompts) > socket.assigns.limits.max_jobs_per_batch ->
        {:noreply,
         put_flash(socket, :error, "Too many prompts for this tier")}

      true ->
        job_specs = Enum.map(prompts, fn prompt -> %{"prompt" => prompt} end)
        uid = socket.assigns.user_id
        limits = Batches.batch_limits_for_user(uid)

        socket =
          socket
          |> assign(creating_batch: true, batch_prompts: raw)
          |> clear_flash()

        case Batches.create_batch(uid, job_specs, %{limits: limits}) do
          {:ok, batch} ->
            {:noreply,
             socket
             |> assign(creating_batch: false)
             |> put_flash(:info, "Batch #{batch.id} created")
             |> push_navigate(to: ~p"/batches/#{batch.id}")}

          {:error, reason} ->
            {:noreply,
             socket
             |> assign(creating_batch: false)
             |> put_flash(:error, batch_error(reason))}
        end
    end
  end

  @impl true
  def handle_info({:generation_done, 200, body}, socket) when is_map(body) do
    {:noreply,
     assign(socket,
       generating: false,
       image_url: Map.get(body, "imageUrl"),
       error: nil
     )}
  end

  def handle_info({:generation_done, _status, body}, socket) when is_map(body) do
    {:noreply,
     assign(socket,
       generating: false,
       error: Map.get(body, "error", "Generation failed")
     )}
  end

  def handle_info({:generation_done, _status, _body}, socket) do
    {:noreply, assign(socket, generating: false, error: "Generation failed")}
  end

  defp random_request_id do
    Base.encode16(:crypto.strong_rand_bytes(8), case: :lower)
  end

  defp batch_error(reason) when is_binary(reason), do: reason
  defp batch_error(reason), do: "Could not create batch (#{inspect(reason)})"
end
