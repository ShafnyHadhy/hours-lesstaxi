import { useEffect, useId, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  Navigate,
  Link,
  useLocation,
  useNavigate,
  useParams,
  useBlocker,
  useOutletContext,
} from "react-router";
import { z } from "zod";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { apiRequest } from "@/features/auth/api";
import { sessionQuery } from "@/features/auth/session";
import { Avatar, EmployeeStatus } from "./identity";
import { directoryLocation, savedDirectory } from "./directory-filters";
import {
  employeeProfile,
  useEmployeeWrites,
  type CreatedEmployee,
  type Employee,
} from "./api";

const requiredText = (max: number) =>
  z.string().trim().min(1, "This field is required.").max(max);
const details = {
  fullName: requiredText(120),
  email: z.string().trim().pipe(z.email("Enter a valid email.").max(254)),
  phone: requiredText(40),
  department: requiredText(100),
  designation: requiredText(100),
};
const createSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, "This field is required.")
    .max(40),
  ...details,
});
const editSchema = z.object({ employeeCode: z.string(), ...details });
type Fields = z.infer<typeof createSchema>;

function useDirectoryReturn() {
  const { data: account } = useQuery(sessionQuery);
  const { state } = useLocation();
  const owner = account?.id ?? "";
  return directoryLocation(savedDirectory(state, owner), owner);
}

const fieldLabels = {
  fullName: "Full name",
  employeeCode: "Employee code",
  email: "Work email",
  phone: "Phone",
  department: "Department",
  designation: "Designation",
} satisfies Record<keyof Fields, string>;

function EmployeeForm({
  employee,
  submitError,
  pending,
  onSave,
  cancel,
  onDirtyChange,
  saved = false,
}: {
  employee?: Employee;
  submitError?: string;
  pending: boolean;
  cancel: ReturnType<typeof directoryLocation>;
  saved?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  onSave: (
    fields: Fields,
    dirtyFields: Partial<Record<keyof Fields, boolean>>,
  ) => void;
}) {
  const prefix = useId();
  const {
    register,
    handleSubmit,
    formState: { errors, dirtyFields, isDirty },
  } = useForm<Fields>({
    defaultValues: employee && {
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      email: employee.email,
      phone: employee.phone,
      department: employee.department,
      designation: employee.designation,
    },
    resolver: zodResolver(employee ? editSchema : createSchema),
  });
  const setEditing = useOutletContext<(dirty: boolean) => void>();
  const unsaved = isDirty && !saved;
  const blocker = useBlocker(unsaved);

  useEffect(() => {
    if (!unsaved) return;
    function leave(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [unsaved]);
  const navigate = useNavigate();

  useEffect(() => {
    setEditing(unsaved);
    onDirtyChange?.(unsaved);
    return () => {
      setEditing(false);
      onDirtyChange?.(false);
    };
  }, [unsaved, setEditing, onDirtyChange]);

  function cancelEdit() {
    void navigate(employee ? `/employees/${employee.id}` : cancel.to, {
      state: cancel.state,
    });
  }

  return (
    <>
      <form
        className="employee-form"
        noValidate
        onSubmit={handleSubmit((fields) => onSave(fields, dirtyFields))}
      >
        {employee && <h2>Edit details</h2>}
        {(Object.keys(fieldLabels) as (keyof Fields)[]).map((name) => {
          const id = `${prefix}-${name}`;
          return (
            <div className="auth-field" key={name}>
              <label htmlFor={id}>{fieldLabels[name]}</label>
              <input
                {...register(name)}
                id={id}
                type={
                  name === "email" ? "email" : name === "phone" ? "tel" : "text"
                }
                disabled={pending}
                readOnly={Boolean(employee) && name === "employeeCode"}
                autoComplete={
                  name === "fullName"
                    ? "name"
                    : name === "email"
                      ? "email"
                      : name === "phone"
                        ? "tel"
                        : undefined
                }
                aria-invalid={Boolean(errors[name])}
                aria-describedby={errors[name] ? `${id}-error` : undefined}
              />
              {errors[name] && (
                <p id={`${id}-error`} className="auth-error">
                  {errors[name].message}
                </p>
              )}
            </div>
          );
        })}
        {submitError && (
          <p className="auth-error" role="alert">
            {submitError}
          </p>
        )}
        <div className="employee-actions">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={cancelEdit}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={pending || (Boolean(employee) && !isDirty)}
          >
            {pending
              ? "Saving…"
              : employee
                ? "Save changes"
                : "Create employee"}
          </Button>
        </div>
      </form>
      {blocker.state === "blocked" && (
        <ConfirmationDialog
          title="Discard unsaved changes?"
          busy={pending}
          onDismiss={() => blocker.reset()}
        >
          {(close) => (
            <>
              <p>Your changes have not been saved.</p>
              <div className="employee-actions">
                <Button type="button" variant="outline" onClick={close}>
                  Keep editing
                </Button>
                <Button
                  type="button"
                  disabled={pending}
                  onClick={() => blocker.proceed()}
                >
                  Discard changes
                </Button>
              </div>
            </>
          )}
        </ConfirmationDialog>
      )}
    </>
  );
}

function CredentialsDialog({
  credentials,
  onDismiss,
}: {
  credentials: CreatedEmployee;
  onDismiss: () => void;
}) {
  const [copyStatus, setCopyStatus] = useState<"" | "copied" | "failed">("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(credentials.temporaryPassword);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  }

  return (
    <ConfirmationDialog title="Employee created" onDismiss={onDismiss}>
      {(close) => (
        <>
          <p>
            This temporary password is displayed once. Share it privately with
            the employee.
          </p>
          <dl className="employee-details">
            <div>
              <dt>Work email</dt>
              <dd>{credentials.employee.email}</dd>
            </div>
            <div>
              <dt>Temporary password</dt>
              <dd>
                <code>{credentials.temporaryPassword}</code>
              </dd>
            </div>
          </dl>
          <div className="employee-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={() => void copy()}
            >
              {copyStatus === "copied" ? (
                <Check aria-hidden="true" />
              ) : (
                <Copy aria-hidden="true" />
              )}
              {copyStatus === "copied" ? "Copied" : "Copy temporary password"}
            </Button>
            <Button type="button" onClick={close}>
              Done
            </Button>
          </div>
          <p role="status">
            {copyStatus === "copied" && "Temporary password copied."}
            {copyStatus === "failed" &&
              "Clipboard unavailable. Select and copy the password manually."}
          </p>
        </>
      )}
    </ConfirmationDialog>
  );
}

export function EmployeeCreate() {
  const navigate = useNavigate();
  const directory = useDirectoryReturn();
  const { refresh, handleError } = useEmployeeWrites();
  const [credentials, setCredentials] = useState<CreatedEmployee | null>(null);
  const create = useMutation({
    networkMode: "always",
    mutationFn: async (fields: Fields) => {
      const result = await apiRequest<CreatedEmployee>("employees", {
        method: "POST",
        body: fields,
      });
      // Keep the password in the one-time dialog state, outside the mutation and query caches.
      setCredentials(result);
    },
    onSuccess: () => {
      void refresh();
    },
    onError: handleError,
  });

  return (
    <section>
      <Link className="directory-back" {...directory}>
        ← All employees
      </Link>
      <h1>Add employee</h1>
      <EmployeeForm
        cancel={directory}
        pending={create.isPending}
        saved={Boolean(credentials)}
        submitError={create.error?.message}
        onSave={(fields) => {
          if (!create.isPending && !credentials) create.mutate(fields);
        }}
      />
      {credentials && (
        <CredentialsDialog
          credentials={credentials}
          onDismiss={() => {
            const id = credentials.employee.id;
            setCredentials(null);
            void navigate(`/employees/${id}`, { state: directory.state });
          }}
        />
      )}
    </section>
  );
}

function useProfile() {
  const { id = "" } = useParams<"id">();
  return useQuery(employeeProfile(id));
}

function ProfileStatus({ error, retry }: { error?: Error; retry: () => void }) {
  const directory = useDirectoryReturn();
  return (
    <section>
      <Link className="directory-back" {...directory}>
        ← All employees
      </Link>
      {error ? (
        <>
          <p role="alert" className="auth-error">
            {error.message}
          </p>
          <Button type="button" variant="secondary" onClick={retry}>
            Retry
          </Button>
        </>
      ) : (
        <p role="status">Loading employee…</p>
      )}
    </section>
  );
}

export function EmployeeProfile({ edit = false }: { edit?: boolean }) {
  const profile = useProfile();
  const directory = useDirectoryReturn();
  const { state } = useLocation();
  const { refresh, handleError } = useEmployeeWrites();

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const update = useMutation({
    networkMode: "always",
    mutationFn: ({
      id,
      fields,
    }: {
      id: string;
      fields: Record<string, string>;
    }) =>
      apiRequest<Employee>(`employees/${id}`, {
        method: "PATCH",
        body: fields,
      }),
    onSuccess: async (employee) => {
      await refresh();
      setSaved(employee.id);
    },
    onError: handleError,
  });

  const [confirm, setConfirm] = useState(false);
  const [deactivated, setDeactivated] = useState(false);
  const deactivate = useMutation({
    networkMode: "always",
    mutationFn: (id: string) =>
      apiRequest<void>(`employees/${id}/deactivate`, {
        method: "POST",
        body: {},
      }),
    onSuccess: async () => {
      await refresh();
      setConfirm(false);
      setDeactivated(true);
    },
    onError: handleError,
  });

  if (!profile.isSuccess)
    return (
      <ProfileStatus
        error={profile.error ?? undefined}
        retry={() => void profile.refetch()}
      />
    );
  const employee = profile.data;
  const editing = edit && employee.active;
  if (saved)
    return (
      <Navigate
        replace
        to={`/employees/${saved}`}
        state={{ ...directory.state, updated: saved }}
      />
    );

  return (
    <section>
      {editing ? (
        <Link
          className="directory-back"
          to={`/employees/${employee.id}`}
          state={directory.state}
        >
          ← Back to profile
        </Link>
      ) : (
        <Link className="directory-back" {...directory}>
          ← All employees
        </Link>
      )}
      <section className="employee-profile-card">
        <div className="employee-profile-head">
          <Avatar employee={employee} large />
          <div className="employee-profile-identity">
            <h1 title={employee.fullName}>{employee.fullName}</h1>
            <div className="employee-profile-meta">
              <EmployeeStatus active={employee.active} />
              <span className="employee-code">{employee.employeeCode}</span>
            </div>
          </div>
          <div className="employee-profile-actions">
            <Link
              className="text-action"
              to={`/reports?employeeId=${employee.id}`}
            >
              View report
            </Link>
            {employee.active && (
              <Button
                type="button"
                variant="outline"
                className="button-danger-outline"
                disabled={hasUnsavedChanges || update.isPending}
                onClick={() => {
                  deactivate.reset();
                  setConfirm(true);
                }}
              >
                Deactivate
              </Button>
            )}
          </div>
        </div>
        {hasUnsavedChanges && (
          <p className="profile-feedback">
            Save or cancel your edits before deactivating.
          </p>
        )}
        {deactivated && <p role="status">Employee deactivated.</p>}
        {state?.updated === employee.id && !deactivated && (
          <p role="status">Employee details updated.</p>
        )}
        {editing ? (
          <EmployeeForm
            cancel={directory}
            key={employee.id}
            employee={employee}
            submitError={update.error?.message}
            pending={update.isPending}
            onDirtyChange={setHasUnsavedChanges}
            onSave={({ employeeCode: _employeeCode, ...fields }, dirty) => {
              const changes = Object.fromEntries(
                Object.entries(fields).filter(
                  ([key]) => dirty[key as keyof Fields],
                ),
              );
              if (!update.isPending && Object.keys(changes).length) {
                update.mutate({ id: employee.id, fields: changes });
              }
            }}
          />
        ) : (
          <div className="employee-details-panel">
            <div className="employee-details-heading">
              <h2>Employee details</h2>
              {employee.active && (
                <Link to="edit" state={directory.state} className="text-action">
                  Edit details
                </Link>
              )}
            </div>
            <dl className="employee-details">
              {(Object.keys(fieldLabels) as (keyof Fields)[]).map((name) => (
                <div key={name}>
                  <dt>{fieldLabels[name]}</dt>
                  <dd>{employee[name]}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </section>
      {confirm && (
        <ConfirmationDialog
          title="Deactivate employee?"
          busy={deactivate.isPending}
          onDismiss={() => setConfirm(false)}
        >
          {(close) => (
            <>
              <p>
                {employee.fullName} will lose account access. Their record will
                be kept.
              </p>
              {deactivate.error && (
                <p role="alert" className="auth-error">
                  {deactivate.error.message}
                </p>
              )}
              <div className="employee-actions">
                <Button
                  type="button"
                  variant="outline"
                  disabled={deactivate.isPending}
                  onClick={close}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deactivate.isPending}
                  onClick={() => deactivate.mutate(employee.id)}
                >
                  {deactivate.isPending
                    ? "Deactivating…"
                    : "Deactivate employee"}
                </Button>
              </div>
            </>
          )}
        </ConfirmationDialog>
      )}
    </section>
  );
}
