import type { OperationalBoardPanelsProps } from "./operational-board-types";
import { IncidentOperationsBoards } from "./incident-operations-boards";
import { ResponseReadinessBoards } from "./response-readiness-boards";
import { PreparednessBoards } from "./preparedness-boards";

export function OperationalBoardPanels(props: OperationalBoardPanelsProps) {
  return (
    <>
      <IncidentOperationsBoards {...props} />
      <ResponseReadinessBoards {...props} />
      <PreparednessBoards {...props} />
    </>
  );
}
