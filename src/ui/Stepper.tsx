import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "../i18n/I18n";

export interface StepperStep {
  id: string;
  label: ReactNode;
}

export interface StepperProps {
  /** The steps in order, with an id and a label each. */
  steps: StepperStep[];
  /** Index of the current step. */
  current: number;
  /** Every step is done (e.g. after the last one succeeded). */
  complete?: boolean;
  /** Called with a done step's index when it's clicked, to go back. Leave out to make steps plain text. */
  onStepClick?: (index: number) => void;
  /** Accessible name for the list. Default "Steps". */
  label?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * Numbered steps of a multistep form: done, current and to come. On phones only the current step keeps its label.
 * Done steps can be buttons that go back.
 */
export function Stepper({ steps, current, complete, onStepClick, label: labelGiven, className }: StepperProps) {
  const t = useT();
  const label = labelGiven ?? t("stepper.label");
  return (
    <ol className={["rgl-stepper", className].filter(Boolean).join(" ")} aria-label={label} style={{ ["--rgl-steps" as string]: steps.length }}>
      {steps.map((s, i) => {
        const state = complete || i < current ? "done" : i === current ? "current" : "todo";
        const body = (
          <>
            <span className="rgl-stepper__mark" aria-hidden="true">
              {state === "done" ? <Check size={14} strokeWidth={2.5} /> : <span className="rgl-trim">{i + 1}</span>}
            </span>
            <span className="rgl-stepper__label rgl-trim">
              {s.label}
              {state === "done" ? <span className="rgl-visually-hidden"> {t("stepper.done")}</span> : null}
            </span>
          </>
        );
        return (
          <li key={s.id} className={`rgl-stepper__step rgl-stepper__step--${state}`} aria-current={state === "current" ? "step" : undefined}>
            {state === "done" && onStepClick && !complete ? (
              <button type="button" className="rgl-stepper__button" onClick={() => onStepClick(i)}>
                {body}
              </button>
            ) : (
              <span className="rgl-stepper__button">{body}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
