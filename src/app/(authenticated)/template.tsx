/// <reference types="react/canary" />

import { ViewTransition } from "react";

export default function AuthenticatedTemplate({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <ViewTransition
      default="none"
      enter={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" }}
      exit={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" }}
    >
      {children}
    </ViewTransition>
  );
}
