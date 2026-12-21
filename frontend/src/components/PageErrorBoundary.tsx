/* If a page cannot be downloaded (connection lost, or a new version was published while the app was open) or fails
   while drawing, show a message with a retry button instead of an empty screen. Opening another page clears it. */
import { CloudOff } from "lucide-react";
import { Component, type ReactNode } from "react";

import { useI18n } from "../i18n";
import { Button, EmptyState } from "./ui";

function PageFailed() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-[1320px] px-4 py-10 lg:px-8" role="alert" data-testid="page-failed">
      <EmptyState
        icon={<CloudOff aria-hidden="true" />}
        title={t("errors.pageLoad")}
        action={<Button onClick={() => window.location.reload()}>{t("errors.retry")}</Button>}
      />
    </div>
  );
}

export class PageErrorBoundary extends Component<{ page: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous: { page: string }) {
    if (this.state.failed && previous.page !== this.props.page) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? <PageFailed /> : this.props.children;
  }
}
