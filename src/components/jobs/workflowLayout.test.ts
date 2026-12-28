import { describe, expect, it } from 'vitest'
import { connections, preferredStep, workflowLayout } from './workflowLayout'

const step = (stepKey: string, ...dependsOn: string[]) => ({ id: 'id-' + stepKey, stepKey, dependsOn })

describe('job workflow', () => {
  it('resolves dependencies by step key even when children are returned first', () => {
    const steps = [step('sync', 'load'), step('load')]
    const { nodes, edges } = workflowLayout(steps)
    expect(nodes[0]!.x).toBeGreaterThan(nodes[1]!.x)
    expect(edges).toMatchObject([{ from: 'id-load', to: 'id-sync' }])
    expect(edges[0]!.path).not.toContain('NaN')
  })

  it('lays out parallel branches separately and joins them at their shared child', () => {
    const { nodes, edges } = workflowLayout([step('read'), step('a', 'read'), step('b', 'read'), step('index', 'a', 'b')])
    expect(edges).toHaveLength(4)
    expect(nodes[1]!.x).toBe(nodes[2]!.x)
    expect(Math.abs(nodes[1]!.y - nodes[2]!.y)).toBeGreaterThanOrEqual(nodes[1]!.height)
    expect(nodes[3]!.x).toBeGreaterThan(nodes[1]!.x)
  })

  it('keeps missing dependencies visible as text without inventing steps', () => {
    const steps = [step('sync', 'missing')]
    expect(connections(steps)[0]!.parents).toEqual([{ key: 'missing', step: undefined }])
    expect(workflowLayout(steps).edges).toEqual([])
  })

  it('prefers errors over running steps, then unfinished steps', () => {
    const steps = ['Succeeded', 'Pending', 'Processing', 'Failed'].map(status => ({ status }))
    expect(preferredStep(steps)).toBe(steps[3])
    expect(preferredStep(steps.slice(0, 3))).toBe(steps[2])
    expect(preferredStep(steps.slice(0, 2))).toBe(steps[1])
    expect(preferredStep([])).toBeUndefined()
  })
})
