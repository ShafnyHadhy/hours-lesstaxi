import { useId, useState, type ReactNode } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HoursWordmark } from "@/components/hours-brand";
import { useAccountMutation } from "./session";

export function HoursCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="page">
      <section className="status-card" aria-label={title}>
        <header className="auth-heading">
          <HoursWordmark className="auth-wordmark" />
        </header>
        {title !== "Hours" && <h1>{title}</h1>}
        {children}
      </section>
    </main>
  );
}

function Field({
  label,
  registration,
  error,
  type = "password",
  autoComplete,
}: {
  label: string;
  registration: UseFormRegisterReturn;
  error?: string;
  type?: "email" | "password" | "text";
  autoComplete: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  const fieldName =
    label === "Confirm new password"
      ? "password confirmation"
      : label.toLowerCase();
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className={isPassword ? "password-field" : undefined}>
        <input
          {...registration}
          id={id}
          type={isPassword && visible ? "text" : type}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {isPassword && (
          <Button
            type="button"
            variant="ghost"
            className="password-toggle"
            aria-label={`${visible ? "Hide" : "Show"} ${fieldName}`}
            onClick={() => setVisible(!visible)}
          >
            {visible ? (
              <EyeOff aria-hidden="true" />
            ) : (
              <Eye aria-hidden="true" />
            )}
          </Button>
        )}
      </div>
      {error && (
        <p className="auth-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

const password = z
  .string()
  .min(1, "Enter your password.")
  .refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    "Use at most 72 UTF-8 bytes.",
  );

const loginSchema = z.object({
  email: z.string().trim().pipe(z.email("Enter a valid email.")),
  password,
});

const changeSchema = z
  .object({
    currentPassword: password,
    newPassword: password.refine(
      (value) => Array.from(value).length >= 15,
      "Use at least 15 characters.",
    ),
    confirmPassword: z.string(),
  })
  .refine(
    ({ newPassword, confirmPassword }) => newPassword === confirmPassword,
    {
      path: ["confirmPassword"],
      message: "Passwords must match.",
    },
  );

export function SignOut() {
  const logout = useAccountMutation("logout");

  return (
    <div className="sign-out">
      <Button
        type="button"
        variant="secondary"
        disabled={logout.isPending}
        onClick={() => logout.mutate({})}
      >
        {logout.isPending ? "Signing out…" : "Sign out"}
      </Button>
      <p className="auth-hint">
        Signing out ends your sessions on all devices.
      </p>
      {logout.error && (
        <p className="auth-error" role="alert">
          {logout.error.message}
        </p>
      )}
    </div>
  );
}

export function Login() {
  const login = useAccountMutation("login");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.input<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  return (
    <HoursCard title="Sign in">
      <form
        className="auth-form"
        noValidate
        onSubmit={handleSubmit((fields) => login.mutate(fields))}
      >
        <Field
          label="Work email"
          registration={register("email")}
          error={errors.email?.message}
          type="email"
          autoComplete="username"
        />
        <Field
          label="Password"
          registration={register("password")}
          error={errors.password?.message}
          autoComplete="current-password"
        />
        {login.error && (
          <p className="auth-error" role="alert">
            {login.error.message}
          </p>
        )}
        <Button type="submit" disabled={login.isPending}>
          {login.isPending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </HoursCard>
  );
}

export function ChangePassword() {
  const change = useAccountMutation("change-password");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.input<typeof changeSchema>>({
    resolver: zodResolver(changeSchema),
  });

  return (
    <HoursCard title="Change password">
      <p className="description">
        Replace your temporary password to continue. Use at least 15 characters.
      </p>
      <form
        className="auth-form"
        noValidate
        onSubmit={handleSubmit(({ currentPassword, newPassword }) =>
          change.mutate({ currentPassword, newPassword }),
        )}
      >
        <Field
          label="Current password"
          registration={register("currentPassword")}
          error={errors.currentPassword?.message}
          autoComplete="current-password"
        />
        <Field
          label="New password"
          registration={register("newPassword")}
          error={errors.newPassword?.message}
          autoComplete="new-password"
        />
        <Field
          label="Confirm new password"
          registration={register("confirmPassword")}
          error={errors.confirmPassword?.message}
          autoComplete="new-password"
        />
        {change.error && (
          <p className="auth-error" role="alert">
            {change.error.message}
          </p>
        )}
        <Button type="submit" disabled={change.isPending}>
          {change.isPending ? "Updating…" : "Update password"}
        </Button>
      </form>
      <SignOut />
    </HoursCard>
  );
}
