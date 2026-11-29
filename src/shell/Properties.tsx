import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { NumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement } from "@ui-sdk/react/number-input";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { useState } from "react";
import type { Command } from "../model/commands";
import { mm, type Mm } from "../model/units";
import { matchesKeys } from "./actions";
import type { BoundField, Inspection } from "./properties";

type Props = { inspection: Inspection | null; execute: (command: Command) => void; onDelete: () => void };

export function Properties({ inspection, execute, onDelete }: Props) {
  if (inspection === null) {
    return <p className="text-sm text-neutral-600">Selecione um item na árvore ou uma peça no 3D.</p>;
  }
  return (
    <section aria-label="Propriedades" className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-neutral-900">{inspection.title}</h2>
      {inspection.fields.map((field) => (
        <PropertyField key={`${inspection.title}:${field.label}`} field={field} execute={execute} />
      ))}
      <Button className="self-start" onClick={onDelete}>
        Apagar
      </Button>
    </section>
  );
}

function PropertyField({ field, execute }: { field: BoundField; execute: (command: Command) => void }) {
  if (field.kind === "choice") {
    return (
      <Field>
        <FieldLabel>{field.label}</FieldLabel>
        <SegmentedControl value={field.value} onValueChange={(value) => value !== null && execute(field.command(value))}>
          <SegmentedControlIndicator />
          {field.options.map((option) => (
            <SegmentedControlItem key={option.value} value={option.value}>
              {option.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </Field>
    );
  }
  return <MmField label={field.label} value={field.value} min={field.min} max={field.max} onCommit={(value) => execute(field.command(value))} />;
}

function MmField({ label, value, min, max, onCommit }: { label: string; value: Mm; min?: number; max?: number; onCommit: (value: Mm) => void }) {
  const [draft, setDraft] = useState<number | null>(value);
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setDraft(value);
  }
  return (
    <Field>
      <FieldLabel>{label} (mm)</FieldLabel>
      <NumberInput
        value={draft}
        onValueChange={setDraft}
        onValueCommit={(next) => {
          if (next === null) setDraft(value);
          else onCommit(mm(Math.round(next)));
        }}
        min={min}
        max={max}
        step={1}
        largeStep={100}
        format={{ useGrouping: false }}
      >
        <NumberInputGroup>
          <NumberInputDecrement aria-label={`Diminuir ${label.toLowerCase()}`} />
          <NumberInputControl
            data-property-field
            onKeyDown={(event) => {
              if (draft === value || !matchesKeys("mod+z", event)) return;
              event.preventDefault();
              setDraft(value);
            }}
          />
          <NumberInputIncrement aria-label={`Aumentar ${label.toLowerCase()}`} />
        </NumberInputGroup>
      </NumberInput>
    </Field>
  );
}
