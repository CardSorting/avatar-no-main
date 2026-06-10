defmodule AvatarBackend.LedgerTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.{Credits, Ledger, LedgerCredits}
  alias AvatarBackend.Ledger.{Accounts, Entry, Journal}

  setup do
    Ledger.reset()
    :ok
  end

  test "grant, spend, and refund maintain balanced postings and hash chain" do
    uid = "ledger-user-1"
    account = Accounts.user(uid)

    assert {:ok, %{credits_remaining: 1_000}} = Credits.get_user_credits(uid, nil)

    assert {:ok, %{credits_remaining: 990, previous_credits: 1_000}} =
             Credits.spend_credits(uid, nil, 10, "google/gemini-2.5-flash-image", "req-1", "create")

    assert {:ok, 1_000} = Credits.refund_credits(uid, nil, 10)
    assert Ledger.balance(account) == 1_000
    assert {:ok, %{balances: balances}} = Ledger.verify()
    assert balances[account] == 1_000
    assert balances[Accounts.revenue()] == 0
    assert balances[Accounts.issuance()] == -1_000
  end

  test "refund is idempotent by request id" do
    uid = "ledger-user-refund"
    account = Accounts.user(uid)

    assert {:ok, %{credits_remaining: 990}} =
             Credits.spend_credits(uid, nil, 10, "model", "req-refund", "create")

    assert {:ok, 1_000} = Credits.refund_credits(uid, nil, 10, "req-refund")
    assert {:ok, 1_000} = Credits.refund_credits(uid, nil, 10, "req-refund")
    assert Ledger.balance(account) == 1_000
    assert length(Ledger.list_entries(account: account)) == 3
  end

  test "ledger status reports integrity and store" do
    uid = "ledger-user-status"
    assert {:ok, _} = Credits.get_user_credits(uid, nil)

    status = Ledger.status()
    assert status.store == "file"
    assert status.entries >= 1
    assert status.integrity == "ok"
    assert status.connectivity == "local"
  end

  test "spend is idempotent by request id" do
    uid = "ledger-user-2"
    account = Accounts.user(uid)

    assert {:ok, %{credits_remaining: 990}} =
             Credits.spend_credits(uid, nil, 10, "google/gemini-2.5-flash-image", "req-dup", "create")

    assert {:ok, %{credits_remaining: 990}} =
             Credits.spend_credits(uid, nil, 10, "google/gemini-2.5-flash-image", "req-dup", "create")

    assert Ledger.balance(account) == 990
    assert length(Ledger.list_entries()) == 2
  end

  test "rejects insufficient credits without appending a spend entry" do
    uid = "ledger-user-3"

    assert {:ok, _} = Credits.get_user_credits(uid, nil)
    assert {:error, :insufficient_credits} = Credits.spend_credits(uid, nil, 2_000, "model", "req-x", "create")
    assert Ledger.balance(Accounts.user(uid)) == 1_000
    assert length(Ledger.list_entries()) == 1
  end

  test "refunds are capped by the configured credit limit" do
    uid = "ledger-user-4"
    account = Accounts.user(uid)

    assert {:ok, %{credits_remaining: 900}} =
             Credits.spend_credits(uid, nil, 100, "model", "req-cap", "create")

    assert {:ok, 1_000} = Credits.refund_credits(uid, nil, 100)
    assert Ledger.balance(account) == 1_000
  end

  test "journal load verifies hash chain integrity" do
    uid = "ledger-user-5"
    assert {:ok, _} = Credits.get_user_credits(uid, nil)

    path = Application.get_env(:avatar_backend, :ledger_path)

    assert {:ok, state} = Journal.load(path)
    assert {:ok, _} = Journal.verify_chain(state)
    assert Journal.get_balance(state, Accounts.user(uid)) == 1_000
  end

  test "detects tampered journal entries" do
    uid = "ledger-user-6"
    assert {:ok, _} = Credits.get_user_credits(uid, nil)

    path = Application.get_env(:avatar_backend, :ledger_path)
    [line | _] = File.read!(path) |> String.split("\n", trim: true)
    tampered = String.replace(line, "\"amount\":1000", "\"amount\":9999")
    File.write!(path, tampered <> "\n")

    assert {:error, _} = Journal.load(path)
  end

  test "load_entries rebuilds balances from an entry list" do
    uid = "ledger-user-load"
    account = Accounts.user(uid)

    assert {:ok, _} = Credits.get_user_credits(uid, nil)

    {:ok, state} = Journal.load(Application.get_env(:avatar_backend, :ledger_path))
    assert Journal.get_balance(state, account) == 1_000

    assert {:ok, rebuilt} = Journal.load_entries(state.entries)
    assert Journal.get_balance(rebuilt, account) == 1_000
  end

  test "entry hashes are deterministic for canonical payloads" do
    postings = [
      %{account: Accounts.issuance(), amount: -100},
      %{account: Accounts.user("hash-user"), amount: 100}
    ]

    assert {:ok, entry} =
             Entry.build(1, Entry.genesis_hash(), "grant:hash-user", "grant", postings, %{})

    assert entry.hash == Entry.compute_hash(Map.delete(entry, :hash))
  end

  test "ledger credits returns noop for invalid refunds" do
    assert {:ok, :noop} = LedgerCredits.refund_credits("user", nil, 0)
    assert {:error, :invalid_amount} = LedgerCredits.refund_credits("user", nil, -5)
  end

  test "rejects negative spend amounts" do
    uid = "ledger-user-negative"

    assert {:ok, _} = Credits.get_user_credits(uid, nil)
    assert {:error, :invalid_amount} = Credits.spend_credits(uid, nil, -5, "model", "req-neg", "create")
    assert Ledger.balance(Accounts.user(uid)) == 1_000
  end

  test "prevents over-spend across sequential spends" do
    uid = "ledger-user-over"
    account = Accounts.user(uid)

    assert {:ok, _} = Credits.get_user_credits(uid, nil)

    assert {:ok, %{credits_remaining: 400}} =
             Credits.spend_credits(uid, nil, 600, "model", "req-over-1", "create")

    assert {:error, :insufficient_credits} =
             Credits.spend_credits(uid, nil, 600, "model", "req-over-2", "create")

    assert Ledger.balance(account) == 400
    assert length(Ledger.list_entries()) == 2
  end

  test "ledger policy blocks direct over-spend records" do
    uid = "ledger-user-direct"
    account = Accounts.user(uid)

    assert {:ok, _} = Credits.get_user_credits(uid, nil)

    assert {:error, :insufficient_credits} =
             Ledger.record(
               "spend:direct-over",
               "spend",
               [
                 %{account: account, amount: -2_000},
                 %{account: Accounts.revenue(), amount: 2_000}
               ],
               %{uid: uid, cost: 2_000, request_id: "direct-over"}
             )

    assert Ledger.balance(account) == 1_000
  end

  test "rejects replaying a spend id with mismatched cost" do
    uid = "ledger-user-mismatch"
    account = Accounts.user(uid)

    assert {:ok, _} = Credits.get_user_credits(uid, nil)

    assert {:ok, %{credits_remaining: 990}} =
             Credits.spend_credits(uid, nil, 10, "model", "req-mismatch", "create")

    assert {:error, :duplicate_request} =
             Credits.spend_credits(uid, nil, 20, "model", "req-mismatch", "create")

    assert Ledger.balance(account) == 990
  end
end
