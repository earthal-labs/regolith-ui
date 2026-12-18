import { CloudOff, Home, LogIn, RotateCcw, SearchX, ShieldX } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";
import { Button, ButtonLink } from "../ui/Button";
import { EmptyState } from "../ui/Skeleton";
import { safeHref } from "../catalog/url";
import { useSiteFeatured } from "./brand";
import type { ErrorPageKind } from "./types";

/** The HTTP status each error page stands for. */
export const ERROR_PAGE_STATUS: Record<ErrorPageKind, number> = { notFound: 404, signIn: 401, noAccess: 403, error: 500 };

/** What was not found, for the default heading ("Map not found"). An administrator's own heading replaces all of them. */
export type ErrorPageSubject = "page" | "map" | "dataset" | "group";

const TITLE: Record<Exclude<ErrorPageKind, "notFound">, MessageKey> = {
  signIn: "error.signIn.title",
  noAccess: "error.noAccess.title",
  error: "error.error.title",
};
const NOT_FOUND: Record<ErrorPageSubject, MessageKey> = {
  page: "error.notFound.page",
  map: "error.notFound.map",
  dataset: "app.datasetNotFound",
  group: "error.notFound.group",
};
const MESSAGE: Record<ErrorPageKind, MessageKey> = {
  notFound: "app.itMayHaveMoved",
  signIn: "error.signIn.message",
  noAccess: "error.noAccess.message",
  error: "error.error.message",
};
const ICON: Record<ErrorPageKind, ReactNode> = {
  notFound: <SearchX size={36} aria-hidden="true" />,
  signIn: <LogIn size={36} aria-hidden="true" />,
  noAccess: <ShieldX size={36} aria-hidden="true" />,
  error: <CloudOff size={36} aria-hidden="true" />,
};

export interface ErrorPageProps {
  /** Which error: `notFound` (404), `signIn` (401), `noAccess` (403) or `error` (500). */
  kind: ErrorPageKind;
  /** What was not found, for the default heading. Default "page". */
  subject?: ErrorPageSubject;
  /** Where Home is. Without it (and without `onHome`), no Home button. */
  homeHref?: string;
  /** Goes Home in the app instead of following `homeHref` (which still serves as the link's address). */
  onHome?: () => void;
  /** Heading level. Default 1: the error is the page. */
  headingLevel?: 1 | 2 | 3;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * A standard error page: not found (404), sign in (401), no access (403) or something went wrong (500), in the site's
 * own words when an administrator wrote some on Organization > Site. A missing item and one the visitor may not see get
 * the same not-found page, so a link gives nothing away. It only shows the error: a server that can answer with a real
 * status should still do so.
 */
export function ErrorPage({ kind, subject = "page", homeHref, onHome, headingLevel = 1, className }: ErrorPageProps): ReactElement {
  const t = useT();
  const auth = useAuth();
  const own = useSiteFeatured()?.errors?.[kind];
  const title = own?.title || t(kind === "notFound" ? NOT_FOUND[subject] : TITLE[kind]);
  const message = own?.message || t(MESSAGE[kind]);
  // Signed out, a link to something private looks missing; signing in may open it.
  const signIn = auth && auth.status === "signed-out" && (kind === "notFound" || kind === "signIn");
  const home =
    homeHref || onHome ? (
      <ButtonLink
        href={safeHref(homeHref ?? "#")}
        variant={signIn || kind === "error" ? "secondary" : "primary"}
        icon={<Home size={16} aria-hidden="true" />}
        onClick={
          onHome
            ? (e) => {
                e.preventDefault();
                onHome();
              }
            : undefined
        }
      >
        {t("error.goHome")}
      </ButtonLink>
    ) : null;
  return (
    <EmptyState
      icon={ICON[kind]}
      heading={title}
      headingLevel={headingLevel}
      className={["rgl-errorpage", className].filter(Boolean).join(" ")}
      action={
        <div className="rgl-errorpage__actions">
          {signIn ? (
            <Button variant="primary" onClick={auth.signIn} icon={<LogIn size={16} aria-hidden="true" />}>
              {t("app.signIn")}
            </Button>
          ) : null}
          {kind === "error" ? (
            <Button variant="primary" onClick={() => location.reload()} icon={<RotateCcw size={16} aria-hidden="true" />}>
              {t("error.tryAgain")}
            </Button>
          ) : null}
          {home}
        </div>
      }
    >
      <p>{message}</p>
      <p className="rgl-errorpage__code">{t("error.code", { status: ERROR_PAGE_STATUS[kind] })}</p>
    </EmptyState>
  );
}
