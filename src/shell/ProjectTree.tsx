import { Tree, TreeGroup, TreeItem, TreeItemIndicator, TreeItemLabel, type TreeItemData } from "@ui-sdk/react/tree";
import { useState } from "react";
import { selectionFromKey, selectionKey, type Selection } from "./selection";

type Props = { items: TreeItemData[]; selection: Selection; onSelect: (selection: Selection) => void };

export function ProjectTree({ items, selection, onSelect }: Props) {
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const branches = items.flatMap(function values(item): string[] {
    return item.children ? [item.value, ...item.children.flatMap(values)] : [];
  });
  return (
    <Tree
      aria-label="Projeto"
      items={items}
      value={selection === null ? null : selectionKey(selection)}
      onValueChange={(value, details) => {
        const next = selectionFromKey(typeof value === "string" ? value : null);
        if (value !== null && next === null) details.cancel();
        else onSelect(next);
      }}
      expanded={branches.filter((value) => !collapsed.includes(value))}
      onExpandedChange={(expanded) => setCollapsed(branches.filter((value) => !expanded.includes(value)))}
      expandOnPress={false}
    >
      <Rows items={items} />
    </Tree>
  );
}

function Rows({ items }: { items: TreeItemData[] }) {
  return items.map((item) => (
    <TreeItem key={item.value} value={item.value}>
      <TreeItemLabel>
        {item.children && <TreeItemIndicator />}
        <span>{item.label}</span>
      </TreeItemLabel>
      {item.children && (
        <TreeGroup>
          <Rows items={item.children} />
        </TreeGroup>
      )}
    </TreeItem>
  ));
}
