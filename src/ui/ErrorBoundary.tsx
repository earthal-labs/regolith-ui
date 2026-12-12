import { Component, type ErrorInfo, type ReactNode } from "react";

export interface ErrorBoundaryProps {
  /** Shown instead of the children after they throw. A function gets the error and a `reset` that tries again. */
  fallback?: ReactNode | ((error: Error, reset: () => void) => ReactNode);
  /** Called once per caught error, e.g. to log it or report it on a layer. */
  onError?: (error: Error, info: ErrorInfo) => void;
  /** Change this (e.g. to the current time or layer list) to clear the error and try the children again. */
  resetKey?: unknown;
  /** The part of the app to guard. */
  children?: ReactNode;
}

interface State {
  error: Error | null;
  key: unknown;
}

/**
 * Keeps an error in one part of an app from blanking the whole page: React unmounts everything up to the nearest
 * boundary, so templates put one around each map layer and one around the app.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, State> {
  state: State = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  static getDerivedStateFromProps(props: ErrorBoundaryProps, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { key: props.resetKey, error: null } : null;
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    const e = error instanceof Error ? error : new Error(String(error));
    console.error("[regolith-ui]", e, info.componentStack);
    this.props.onError?.(e, info);
  }

  reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { fallback = null } = this.props;
    return typeof fallback === "function" ? fallback(error, this.reset) : fallback;
  }
}
