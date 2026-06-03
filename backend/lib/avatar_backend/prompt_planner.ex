defmodule AvatarBackend.PromptPlanner do
  @moduledoc """
  Boundary for procedural prompt planning.

  The batch expander asks this module for unique, concrete image prompts when a
  recipe is marked procedural. The default implementation uses OpenRouter with a
  Gemini text model; tests can replace the implementation through app config.
  """

  @type request :: %{
          required(:count) => pos_integer(),
          required(:recipe) => map(),
          required(:max_prompt_chars) => pos_integer()
        }

  @callback generate(request()) :: {:ok, [String.t()]} | {:error, term()}

  def generate(%{} = request), do: impl().generate(request)

  def impl do
    Application.get_env(:avatar_backend, __MODULE__, [])
    |> Keyword.get(:impl, AvatarBackend.PromptPlanner.OpenRouter)
  end
end
