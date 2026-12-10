function demoUnavailable(): never {
  throw new Error("Demo features are unavailable in release builds.");
}

export {
  demoUnavailable as downloadDemo,
  demoUnavailable as getDemoPersonas,
  demoUnavailable as requestDemo,
  demoUnavailable as submitDemoStageReport,
  demoUnavailable as uploadDemoChatAttachment,
  demoUnavailable as uploadDemoStageFeedback,
};
