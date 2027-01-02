import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { useAccountMutation } from "./session";

export function SignOutAction({ editing = false }: { editing?: boolean }) {
  const logout = useAccountMutation("logout");
  const submitting = useRef(false);

  async function signOut() {
    if (submitting.current) return;
    submitting.current = true;
    try {
      await logout.mutateAsync({});
    } catch {
      // The mutation supplies the error shown in the account controls.
    } finally {
      submitting.current = false;
    }
  }

  return (
    <div className="sign-out-action">
      <Button
        type="button"
        variant="ghost"
        disabled={logout.isPending || editing}
        onClick={() => void signOut()}
      >
        {logout.isPending ? "Signing out…" : "Sign out on all devices"}
      </Button>
      {editing && (
        <p role="status">Save or cancel your edits before signing out.</p>
      )}
      {logout.error && (
        <p role="alert" className="auth-error">
          {logout.error.message}
        </p>
      )}
    </div>
  );
}
