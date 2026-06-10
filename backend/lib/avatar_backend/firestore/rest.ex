defmodule AvatarBackend.Firestore.Rest do
  @moduledoc """
  Shared Firestore REST helpers for server-side admin writes.
  """
  alias AvatarBackend.{FirebaseAdmin, HttpClient}

  def project_id do
    Application.get_env(:avatar_backend, :firebase_project_id)
  end

  def base_url do
    "https://firestore.googleapis.com/v1/#{document_path()}"
  end

  def document_path do
    "projects/#{project_id()}/databases/(default)/documents"
  end

  def document_url(collection, id), do: "#{base_url()}/#{collection}/#{URI.encode(id)}"

  def document_name(collection, id), do: "#{document_path()}/#{collection}/#{id}"

  def authed_request(method, url, body) do
    case FirebaseAdmin.get_access_token() do
      {:ok, token} ->
        headers = [{"authorization", "Bearer #{token}"}, {"content-type", "application/json"}]
        HttpClient.request(method, url, headers, body)

      {:error, reason} ->
        {:error, {:service_account_unconfigured, reason}}
    end
  end

  def get_document(collection, id) do
    case authed_request(:get, document_url(collection, id), nil) do
      {:ok, {{_, 200, _}, _h, body}} ->
        case decode_json(body) do
          {:ok, document} -> {:ok, document}
          _ -> :error
        end

      _ ->
        :error
    end
  end

  def commit(writes) do
    url = "#{base_url()}:commit"
    body = %{"writes" => writes} |> Jason.encode!()
    authed_request(:post, url, body)
  end

  def run_query(query) do
    url = "#{base_url()}:runQuery"
    body = Jason.encode!(query)
    authed_request(:post, url, body)
  end

  def encode_attrs(attrs) do
    Map.new(attrs, fn {key, value} -> {Atom.to_string(key), encode_value(value)} end)
  end

  def encode_value(nil), do: %{"nullValue" => nil}
  def encode_value(value) when is_binary(value), do: %{"stringValue" => value}
  def encode_value(value) when is_integer(value), do: %{"integerValue" => Integer.to_string(value)}
  def encode_value(value) when is_atom(value), do: %{"stringValue" => Atom.to_string(value)}
  def encode_value(%DateTime{} = dt), do: %{"timestampValue" => DateTime.to_iso8601(dt)}

  def encode_value(value) when is_map(value) do
    %{
      "mapValue" => %{
        "fields" =>
          Map.new(value, fn {key, inner} ->
            {to_string(key), encode_value(inner)}
          end)
      }
    }
  end

  def fields(document), do: Map.get(document, "fields", %{})

  def str(fields, key) do
    case Map.get(fields, key) do
      %{"stringValue" => value} -> value
      _ -> nil
    end
  end

  def int(fields, key) do
    case Map.get(fields, key) do
      %{"integerValue" => value} when is_binary(value) -> String.to_integer(value)
      %{"integerValue" => value} when is_integer(value) -> value
      _ -> nil
    end
  end

  def map_value(fields, key) do
    case Map.get(fields, key) do
      %{"mapValue" => %{"fields" => inner}} -> inner
      _ -> %{}
    end
  end

  def update_time(document), do: Map.get(document, "updateTime")

  def failed_precondition?(body) when is_binary(body) do
    String.contains?(body, "FAILED_PRECONDITION") or String.contains?(body, "ALREADY_EXISTS")
  end

  def failed_precondition?(_), do: false

  def decode_json(body) do
    {:ok, :json.decode(body)}
  rescue
    _ -> {:error, :bad_json}
  end
end
