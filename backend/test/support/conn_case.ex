defmodule AvatarBackendWeb.ConnCase do
  @moduledoc """
  Test case for endpoint/controller (HTTP) tests. Requests are dispatched through
  `AvatarBackendWeb.Endpoint` in-process via `Phoenix.ConnTest`.
  """
  use ExUnit.CaseTemplate

  using do
    quote do
      import Plug.Conn
      import Phoenix.ConnTest
      import AvatarBackendWeb.ConnCase
      import AvatarBackendWeb.AuthHelpers

      @endpoint AvatarBackendWeb.Endpoint
    end
  end

  setup do
    {:ok, conn: Phoenix.ConnTest.build_conn()}
  end
end
