import { Graph, layout, type GraphLabel, type NodeLabel, type Point } from '@dagrejs/dagre'
import type { JobStepModel } from '@/services/api/jobs'

type Step = Pick<JobStepModel, 'id' | 'stepKey' | 'dependsOn'>

export function preferredStep<T extends { status: string }>(steps: T[]) {
  return steps.find(s => s.status === 'Failed')
    ?? steps.find(s => ['Processing', 'Locked', 'CancellationRequested'].includes(s.status))
    ?? steps.find(s => s.status === 'Waiting' || s.status === 'Pending')
    ?? steps[0]
}

export function connections<T extends Step>(steps: T[]) {
  const keys = new Map(steps.map(step => [step.stepKey ?? step.id, step]))
  return steps.map(step => ({
    step, parents: step.dependsOn.map(key => ({ key, step: keys.get(key) })),
  }))
}

export function workflowLayout(steps: Step[]) {
  const width = steps.length <= 2 ? 326 : 268
  const height = 98
  const graph = new Graph<GraphLabel, NodeLabel, { points: Point[] }>()
  graph.setGraph({ rankdir: 'LR', ranksep: 88, nodesep: 22, marginx: 24, marginy: 24 })
  for (const step of steps) graph.setNode(step.id, { width, height })
  for (const { step, parents } of connections(steps)) {
    for (const parent of parents) {
      if (parent.step && parent.step.id !== step.id) graph.setEdge(parent.step.id, step.id, { points: [] })
    }
  }
  layout(graph)
  const nodes = steps.map(({ id }) => {
    const { x, y } = graph.node(id)
    return { id, x: x! - width / 2, y: y! - height / 2, width, height }
  })
  const edges = graph.edges().map(edge => {
    const points = graph.edge(edge).points
    const start = points[0]!
    const end = points[points.length - 1]!
    const mid = (start.x + end.x) / 2
    // Keep Dagre's routing points for edges which skip a column.
    const path = points.length === 3 && end.x > start.x
      ? `M${start.x} ${start.y} C${mid} ${start.y} ${mid} ${end.y} ${end.x} ${end.y}`
      : 'M' + points.map(p => `${p.x} ${p.y}`).join(' L')
    return { from: edge.v, to: edge.w, path }
  })
  return { width: graph.graph().width!, height: graph.graph().height!, nodes, edges }
}
