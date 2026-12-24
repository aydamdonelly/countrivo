"use client";

import { ErrorPage, type RouteErrorProps } from "@/features/shell/error-page";

export default function RouteError(props: RouteErrorProps) {
  return <ErrorPage {...props} />;
}
