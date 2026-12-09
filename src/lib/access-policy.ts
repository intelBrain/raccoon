export type AccessFlags = {
  subscriptionEnabled: boolean;
  directConnectEnabled: boolean;
};

export type AccessMode = AccessFlags & {
  subscriptionMandatory: boolean;
  directConnectMandatory: boolean;
};

/** Each switch is independent. Both can be on, one can be on, or both can be off. */
export function applyAccessChange(current: AccessFlags, patch: Partial<AccessFlags>): AccessMode {
  const subscriptionEnabled = patch.subscriptionEnabled !== undefined ? Boolean(patch.subscriptionEnabled) : current.subscriptionEnabled;
  const directConnectEnabled = patch.directConnectEnabled !== undefined ? Boolean(patch.directConnectEnabled) : current.directConnectEnabled;
  return {
    subscriptionEnabled,
    directConnectEnabled,
    subscriptionMandatory: subscriptionEnabled && !directConnectEnabled,
    directConnectMandatory: directConnectEnabled && !subscriptionEnabled,
  };
}
