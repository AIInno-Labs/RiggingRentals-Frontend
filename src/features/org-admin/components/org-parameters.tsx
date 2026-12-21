"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PendingLabel, Spinner } from "@/components/spinner";
import { ToneBadge } from "@/features/super-admin/components/common/badges";
import { SelectBox, ToggleSwitch } from "@/features/super-admin/components/common/form-parts";
import { EmptyState, PageHeader, Panel, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { saveOrgParameterAction } from "@/features/org-admin/actions";
import { APP_TIME_ZONE_NAME } from "@/lib/format-date";
import { cn } from "@/lib/utils";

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
    <div>
      <PageHeader
        eyebrow="Organisation"
        title="Settings"
        description="Settings your platform administrator lets your organisation change. Until you save your own value, the platform default is used."
      />

      <Panel className="mb-6 px-7 py-5">
        <div className="grid gap-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:items-center lg:gap-6">
          <div className="min-w-0">
            <p className="text-[16px] font-semibold text-brand-ink">Time zone</p>
            <p className="mt-1 text-[13px] text-zinc-500">All dates and times in the app are shown in this time zone.</p>
          </div>
          <p className="text-[15px] text-brand-ink lg:text-right">
            Perth · {APP_TIME_ZONE_NAME}
          </p>
        </div>
      </Panel>

      {parameters.length === 0 ? (
        <Panel>
          <EmptyState>There are no settings your organisation can change yet.</EmptyState>
        </Panel>
      ) : (
        <div className="grid gap-6">
          {groups.map((group) => (
            <Panel key={group} className="px-7 pt-6 pb-2">
              <h3 className="border-b border-zinc-200 pb-4 font-display text-[24px] leading-tight font-semibold text-brand-ink">
                {group}
              </h3>
              <div className="divide-y divide-zinc-200">
                {parameters
                  .filter((p) => p.group === group)
                  .map((p) => (
                    <ParameterRow key={p.name} parameter={p} />
                  ))}
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}

const CONTROL = "h-11 min-w-0 flex-1 rounded-lg bg-white px-3.5 text-[15px]";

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
    <div className="grid gap-3 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:items-center lg:gap-6">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-[16px] font-semibold text-brand-ink">
          {p.label}
          <ToneBadge tone={p.inherited ? "neutral" : "brand"} className="m-0">
            {p.inherited ? "Platform default" : "Your value"}
          </ToneBadge>
        </p>
        <p className="mt-1 font-mono text-[13px] text-zinc-500">{p.name}</p>
        {p.hint ? <p className="mt-1 text-[13px] text-zinc-500">{p.hint}</p> : null}
      </div>

      {p.type === "boolean" ? (
        <div className="flex items-center gap-3 lg:justify-end">
          {pending ? <Spinner className="text-zinc-500" /> : null}
          <ToggleSwitch
            checked={p.value === "true"}
            disabled={pending}
            onCheckedChange={(checked) => save(checked ? "true" : "false")}
            aria-label={p.label}
          />
          <span className="w-7 text-[15px] text-zinc-600">{p.value === "true" ? "On" : "Off"}</span>
        </div>
      ) : (
        <form
          className="flex gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            save(value);
          }}
        >
          {p.type === "select" ? (
            <SelectBox
              className={CONTROL}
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
            </SelectBox>
          ) : (
            <Input
              className={cn(CONTROL, p.type === "secret" && "font-mono")}
              type={p.type === "secret" ? "password" : p.type === "number" ? "number" : "text"}
              value={value}
              placeholder={p.type === "secret" ? (p.hasValue ? `${p.value}  — type to replace` : "Not set") : ""}
              autoComplete="off"
              disabled={pending}
              onChange={(e) => setValue(e.target.value)}
              aria-label={p.label}
            />
          )}
          <Button type="submit" variant="outline" className={cn(SA_BUTTON.outline, "h-11 px-5")} disabled={pending || !dirty}>
            <PendingLabel pending={pending}>Save</PendingLabel>
          </Button>
        </form>
      )}
    </div>
  );
}
