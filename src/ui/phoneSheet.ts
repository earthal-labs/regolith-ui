/**
 * Window event a phone sheet sends when it opens (detail: who opened it), so the other sheets close. A phone has room
 * for one: the action panels and the map's feature sheet listen for it.
 */
export const PHONE_SHEET_EVENT = "regolith:sheet";
