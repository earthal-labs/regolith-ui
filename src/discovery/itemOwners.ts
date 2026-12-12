import { createContext, useContext } from "react";

/** Who an item belongs to, as cards and item pages name them. */
export interface ItemByline {
  name: string;
  image?: string;
}

/**
 * Item owners by id, from whoever knows them (a portal: its members). Cards and item pages name an item's owner from
 * here before the catalog's publisher, so the name shown is the member's own name. Without a provider, the publisher.
 */
export const ItemOwnersContext = /* @__PURE__ */ createContext<Readonly<Record<string, ItemByline>> | null>(null);

/** The owner to name for an item, or undefined to fall back to the catalog's publisher. */
export function useItemByline(id: string | undefined): ItemByline | undefined {
  const owners = useContext(ItemOwnersContext);
  return id && owners && Object.hasOwn(owners, id) ? owners[id] : undefined;
}
