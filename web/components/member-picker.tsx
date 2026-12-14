"use client";

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { StrKey } from "@stellar/stellar-sdk";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { PERSONAS, SAVER_PERSONAS } from "@/lib/config";
import { cn } from "@/lib/utils";
import { AddressChip } from "./address";
import { Button } from "./ui/button";
import { Input } from "./ui/misc";

function Row({ address, index, onRemove, label }: { address: string; index: number; onRemove: () => void; label: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: address });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-3 rounded-[14px] border border-line bg-surface p-2.5 pr-2",
        isDragging && "z-10 shadow-lift ring-2 ring-primary",
      )}
    >
      <button
        type="button"
        className="cursor-grab touch-none rounded-md p-1 text-muted hover:bg-surface-2 active:cursor-grabbing"
        aria-label={`Reorder ${label}. Use space then arrow keys.`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-5" />
      </button>
      <span className="num flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-small font-bold text-primary">
        {index + 1}
      </span>
      <AddressChip address={address} size={30} className="min-w-0 flex-1" sub={`Receives in round ${index + 1}`} />
      <button type="button" onClick={onRemove} className="rounded-md p-2 text-muted hover:bg-coral-500/10 hover:text-coral-700" aria-label={`Remove ${label}`}>
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}

/** Members in payout order — drag to reorder. */
export function MemberPicker({ members, onChange }: { members: string[]; onChange: (m: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const add = (a: string) => {
    const addr = a.trim();
    if (!StrKey.isValidEd25519PublicKey(addr)) return setErr("That doesn't look like a Stellar address (starts with G, 56 characters).");
    if (members.includes(addr)) return setErr("Already in the circle.");
    if (members.length >= 12) return setErr("A circle can have at most 12 members.");
    setErr(null);
    setDraft("");
    onChange([...members, addr]);
  };

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = members.indexOf(String(e.active.id));
    const to = members.indexOf(String(e.over.id));
    onChange(arrayMove(members, from, to));
  };

  const quick = SAVER_PERSONAS.filter((p) => p.address && !members.includes(p.address));

  return (
    <div className="space-y-4">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={members} strategy={verticalListSortingStrategy}>
          <ol className="space-y-2" aria-label="Members in payout order">
            {members.map((m, i) => (
              <Row key={m} address={m} index={i} label={PERSONAS.find((p) => p.address === m)?.name ?? `member ${i + 1}`} onRemove={() => onChange(members.filter((x) => x !== m))} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>

      {quick.length > 0 && (
        <div>
          <p className="label-micro mb-2 text-muted">Add a demo persona</p>
          <div className="flex flex-wrap gap-2">
            {quick.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => add(p.address)}
                className="inline-flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1.5 text-small font-semibold text-ink hover:border-primary hover:bg-primary-soft"
              >
                <Plus className="size-3.5" /> {p.name} {p.flag}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <label htmlFor="member-addr" className="label-micro mb-2 block text-muted">
          Or paste a Stellar address
        </label>
        <div className="flex gap-2">
          <Input
            id="member-addr"
            value={draft}
            placeholder="G…"
            invalid={Boolean(err)}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add(draft);
              }
            }}
            className="num"
          />
          <Button type="button" variant="secondary" onClick={() => add(draft)}>
            Add
          </Button>
        </div>
        {err && (
          <p role="alert" className="mt-1.5 text-small text-coral-700 dark:text-coral-500">
            {err}
          </p>
        )}
      </div>
    </div>
  );
}
