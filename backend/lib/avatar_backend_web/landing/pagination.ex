defmodule AvatarBackendWeb.Landing.Pagination do
  @moduledoc false

  defdelegate page_items(current, total, opts \\ []), to: AvatarBackendWeb.Pagination
  defdelegate page_numbers(items), to: AvatarBackendWeb.Pagination
  defdelegate needs_redirect?(requested_page, pagination), to: AvatarBackendWeb.Pagination
  defdelegate paginate(items, page, per_page), to: AvatarBackendWeb.Pagination
  defdelegate summary(pagination, noun), to: AvatarBackendWeb.Pagination
  defdelegate parse_page(page), to: AvatarBackendWeb.Pagination
  defdelegate parse_page_request(page), to: AvatarBackendWeb.Pagination
  defdelegate redundant_first_page_param?(raw, page), to: AvatarBackendWeb.Pagination
  defdelegate show_first_last?(total_pages), to: AvatarBackendWeb.Pagination
end
