defmodule AvatarBackendWeb.ChannelCase do
  @moduledoc """
  Test case for socket/channel tests, backed by `Phoenix.ChannelTest`.
  """
  use ExUnit.CaseTemplate

  using do
    quote do
      import Phoenix.ChannelTest
      import AvatarBackendWeb.ChannelCase

      @endpoint AvatarBackendWeb.Endpoint
    end
  end
end
