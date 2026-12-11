import useWorkspace from "@/lib/swr/use-workspace";
import { Button, Modal } from "@dub/ui";
import {
  Dispatch,
  FormEvent,
  SetStateAction,
  useCallback,
  useMemo,
  useState,
} from "react";
import { useSWRConfig } from "swr";

// Staff accounts: created by the current user, log in with their own email + password
// (or Google with the same email), are not billed seats.
function AddStaffModal({
  showAddStaffModal,
  setShowAddStaffModal,
}: {
  showAddStaffModal: boolean;
  setShowAddStaffModal: Dispatch<SetStateAction<boolean>>;
}) {
  const { id: workspaceId, slug } = useWorkspace();
  const { mutate } = useSWRConfig();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canSubmit = useMemo(
    () => name.trim() && email.trim() && password.length >= 8,
    [name, email, password],
  );

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !workspaceId) return;

    setSaving(true);
    setError(null);

    const res = await fetch(`/api/workspaces/${workspaceId}/sub-users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });

    setSaving(false);

    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setError(body?.error?.message ?? "Failed to create staff account.");
      return;
    }

    await mutate(`/api/workspaces/${workspaceId}/users`);
    setName("");
    setEmail("");
    setPassword("");
    setShowAddStaffModal(false);
  };

  return (
    <Modal
      showModal={showAddStaffModal}
      setShowModal={setShowAddStaffModal}
      className="max-w-md"
    >
      <form onSubmit={onSubmit}>
        <div className="space-y-2 border-b border-neutral-200 px-4 py-4 sm:px-6">
          <h3 className="text-lg font-medium">Add staff</h3>
          <p className="text-sm text-neutral-500">
            Create an account for your staff in {slug}. They can log in with
            this email and password, or with Google using the same email. Staff
            accounts are not billed as seats, and you can see the links they
            create.
          </p>
        </div>

        <div className="flex flex-col space-y-4 bg-neutral-50 px-4 py-4 sm:px-6">
          <label className="flex flex-col space-y-1 text-sm">
            <span className="font-medium text-neutral-700">Name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-md border border-neutral-300 px-3 py-1.5"
            />
          </label>
          <label className="flex flex-col space-y-1 text-sm">
            <span className="font-medium text-neutral-700">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-md border border-neutral-300 px-3 py-1.5"
            />
          </label>
          <label className="flex flex-col space-y-1 text-sm">
            <span className="font-medium text-neutral-700">
              Password (min. 8 characters)
            </span>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-md border border-neutral-300 px-3 py-1.5"
            />
          </label>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <Button
            type="submit"
            text="Create staff account"
            loading={saving}
            disabled={!canSubmit}
          />
        </div>
      </form>
    </Modal>
  );
}

export function useAddStaffModal() {
  const [showAddStaffModal, setShowAddStaffModal] = useState(false);

  const AddStaffModalCallback = useCallback(() => {
    return (
      <AddStaffModal
        showAddStaffModal={showAddStaffModal}
        setShowAddStaffModal={setShowAddStaffModal}
      />
    );
  }, [showAddStaffModal, setShowAddStaffModal]);

  return useMemo(
    () => ({
      setShowAddStaffModal,
      AddStaffModal: AddStaffModalCallback,
    }),
    [setShowAddStaffModal, AddStaffModalCallback],
  );
}
