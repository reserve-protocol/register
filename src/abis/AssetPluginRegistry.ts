export default [
  {
    inputs: [{ internalType: 'address', name: '_asset', type: 'address' }],
    name: 'isDeprecated',
    outputs: [{ internalType: 'bool', name: '', type: 'bool' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      { internalType: 'bytes32', name: '_versionHash', type: 'bytes32' },
      { internalType: 'address', name: '_asset', type: 'address' },
    ],
    name: 'isValidAsset',
    outputs: [{ internalType: 'bool', name: '', type: 'bool' }],
    stateMutability: 'view',
    type: 'function',
  },
] as const
