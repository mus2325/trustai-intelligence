declare module 'virtual:trustai-public-evidence' {
  const evidence: import('../experiments/evidence.ts').PublishedEvidence | null
  export default evidence
}
