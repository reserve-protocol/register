export default [
  {
    inputs: [{ internalType: 'bool', name: '_mainnet', type: 'bool' }],
    stateMutability: 'nonpayable',
    type: 'constructor',
  },
  {
    inputs: [{ internalType: 'uint256', name: 'index', type: 'uint256' }],
    name: 'Err',
    type: 'error',
  },
  {
    inputs: [],
    name: 'NEW_VERSION_HASH',
    outputs: [{ internalType: 'bytes32', name: '', type: 'bytes32' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'PRIOR_VERSION_HASH',
    outputs: [{ internalType: 'bytes32', name: '', type: 'bytes32' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      { internalType: 'contract IRToken', name: 'rToken', type: 'address' },
      { internalType: 'uint48', name: 'newTradingDelay', type: 'uint48' },
    ],
    name: 'castSpell',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [],
    name: 'deployer',
    outputs: [
      { internalType: 'contract IDeployer', name: '', type: 'address' },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'mainnet',
    outputs: [{ internalType: 'bool', name: '', type: 'bool' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'registries',
    outputs: [
      {
        internalType: 'contract VersionRegistry',
        name: 'versionRegistry',
        type: 'address',
      },
      {
        internalType: 'contract AssetPluginRegistry',
        name: 'assetPluginRegistry',
        type: 'address',
      },
      {
        internalType: 'contract DAOFeeRegistry',
        name: 'daoFeeRegistry',
        type: 'address',
      },
      {
        internalType: 'contract ITrustedFillerRegistry',
        name: 'trustedFillerRegistry',
        type: 'address',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [{ internalType: 'contract IRToken', name: '', type: 'address' }],
    name: 'supported',
    outputs: [{ internalType: 'bool', name: '', type: 'bool' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'version',
    outputs: [{ internalType: 'string', name: '', type: 'string' }],
    stateMutability: 'pure',
    type: 'function',
  },
] as const
