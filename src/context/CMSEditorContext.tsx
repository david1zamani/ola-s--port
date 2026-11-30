import React, { createContext, useContext } from 'react';

interface CMSEditorContextValue {
  isEditorPreview: boolean;
  selectedComponentId: string | null;
  selectComponent: (id: string) => void;
  focusedVideoClipIndex: number | null;
  setFocusedVideoClipIndex: (idx: number | null) => void;
  focusedWorkflowStepIndex: number | null;
  setFocusedWorkflowStepIndex: (idx: number | null) => void;
}

const CMSEditorContext = createContext<CMSEditorContextValue>({
  isEditorPreview: false,
  selectedComponentId: null,
  selectComponent: () => {},
  focusedVideoClipIndex: null,
  setFocusedVideoClipIndex: () => {},
  focusedWorkflowStepIndex: null,
  setFocusedWorkflowStepIndex: () => {},
});

export const CMSEditorPreviewProvider: React.FC<{
  value: CMSEditorContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => {
  return <CMSEditorContext.Provider value={value}>{children}</CMSEditorContext.Provider>;
};

export function useEditorPreview() {
  return useContext(CMSEditorContext);
}
