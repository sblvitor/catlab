import { Command, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandList, CommandShortcut } from "@ui-sdk/react/command";
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import type { Action, ActionContext, ActionGroup } from "./actions";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; actions: Action[]; ctx: ActionContext };

export function Palette({ open, onOpenChange, actions, ctx }: Props) {
  const groups = [...new Set(actions.map((a) => a.group))];
  const run = (id: string) => {
    onOpenChange(false);
    actions.find((a) => a.id === id)?.run(ctx);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop />
      <DialogContent className="w-[28rem] max-w-full">
        <DialogTitle>Paleta de comandos</DialogTitle>
        <Command onAction={run}>
          <CommandInput aria-label="Buscar comandos" placeholder="Digite um comando…" />
          <CommandEmpty>Nenhum comando encontrado.</CommandEmpty>
          <CommandList className="max-h-80 overflow-y-auto">
            {groups.map((group: ActionGroup) => (
              <CommandGroup key={group}>
                <CommandGroupLabel>{group}</CommandGroupLabel>
                {actions
                  .filter((a) => a.group === group)
                  .map((action) => {
                    const reason = action.disabled(ctx);
                    return (
                      <CommandItem key={action.id} value={action.id} label={action.label} disabled={reason !== null}>
                        <span>{action.label}</span>
                        {reason !== null && <span className="ml-auto text-xs text-neutral-600">{reason}</span>}
                        {reason === null && action.keys && <CommandShortcut className="ml-auto text-xs text-neutral-600" shortcut={action.keys[0]} />}
                      </CommandItem>
                    );
                  })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
