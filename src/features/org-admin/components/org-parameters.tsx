"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/features/super-admin/components/common/form-parts";
import { saveOrgParameterAction } from "@/features/org-admin/actions";

/** One org-editable setting, prepared on the server (secrets arrive masked). */
export type OrgParameterView = {
  name: string;
  label: string;
  group: string;
  hint: string;
  type: "boolean" | "number" | "secret" | "select" | "text";
  options: string[];
  /** Current value as text; for secrets only the masked form. */
  value: string;
  hasValue: boolean;
  inherited: boolean;
};

export function OrgParameters({ parameters }: { parameters: OrgParameterView[] }) {
  const groups = [...new Set(parameters.map((p) => p.group))];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl font-semibold">Parameters</h2>
        <p className="text-sm text-muted-foreground">
          Settings your platform administrator lets your organization change. Until you save your own value, the
          platform default is used.
        </p>
      </div>

      {parameters.length === 0 ? (
        <p className="steel-panel rounded-2xl px-4 py-6 text-center text-sm text-muted-foreground">
          There are no settings your organization can change yet.
        </p>
      ) : (
        groups.map((group) => (
          <section key={group} className="steel-panel rounded-2xl p-4">
            <h3 className="mb-3 text-sm font-semibold">{group}</h3>
            <div className="divide-y divide-zinc-200">
              {parameters
                .filter((p) => p.group === group)
                .map((p) => (
                  <ParameterRow key={p.name} parameter={p} />
                ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}

function ParameterRow({ parameter: p }: { parameter: OrgParameterView }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, setValue] = useState(p.type === "secret" ? "" : p.value);
  const dirty = p.type === "secret" ? value !== "" : value !== p.value;

  function save(next: string) {
    start(async () => {
      const result = await saveOrgParameterAction({ name: p.name, value: next });
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`${p.label} saved`);
      if (p.type === "secret") setValue("");
      router.refresh();
    });
  }

  return (
    <div className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center sm:gap-4">
      <div>
        <p className="text-sm font-medium">
          {p.label}{" "}
          {p.inherited ? (
            <Badge variant="outline" className="ml-1 align-middle text-[11px]">
              Platform default
            </Badge>
          ) : (
            <Badge variant="secondary" className="ml-1 align-middle text-[11px]">
              Your value
            </Badge>
          )}
        </p>
        <p className="font-mono text-[11px] text-muted-foreground">{p.name}</p>
        {p.hint ? <p className="mt-0.5 text-xs text-muted-foreground">{p.hint}</p> : null}
      </div>

      {p.type === "boolean" ? (
        <div className="flex items-center gap-2">
          <Switch
            checked={p.value === "true"}
            disabled={pending}
            onCheckedChange={(checked) => save(checked ? "true" : "false")}
            aria-label={p.label}
          />
          <span className="text-sm text-muted-foreground">{p.value === "true" ? "On" : "Off"}</span>
        </div>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save(value);
          }}
        >
          {p.type === "select" ? (
            <NativeSelect
              className="min-w-0 flex-1"
              value={value}
              disabled={pending}
              onChange={(e) => setValue(e.target.value)}
              aria-label={p.label}
            >
              {p.options.includes(value) ? null : <option value={value}>{value || "Choose…"}</option>}
              {p.options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </NativeSelect>
          ) : (
            <Input
              className="min-w-0 flex-1"
              type={p.type === "secret" ? "password" : p.type === "number" ? "number" : "text"}
              value={value}
              placeholder={p.type === "secret" ? (p.hasValue ? `${p.value} — type to replace` : "Not set") : ""}
              autoComplete="off"
              disabled={pending}
              onChange={(e) => setValue(e.target.value)}
              aria-label={p.label}
            />
          )}
          <Button type="submit" size="sm" disabled={pending || !dirty}>
            Save
          </Button>
        </form>
      )}
    </div>
  );
}
