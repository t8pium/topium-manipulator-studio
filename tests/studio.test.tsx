// @vitest-environment jsdom
import { beforeAll, afterEach, it, expect, vi } from 'vitest'
import { act, cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { compute } from '../src/engine/run'
import type { Scenario } from '../src/engine/types'
import { App } from '../src/app/App'
const hold = vi.hoisted(() => ({ enabled: false, late: [] as (() => void)[], terminated: 0 }))
vi.mock('../src/app/plan.worker?worker&inline', () => ({
  default: class {
    onmessage!: (event: { data: ReturnType<typeof compute> }) => void
    postMessage(input: Scenario) {
      const reply = () => this.onmessage({ data: compute(input) })
      if (hold.enabled) hold.late.push(reply)
      else reply()
    }
    terminate() {
      hold.terminated++
    }
  },
}))
beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
})
afterEach(cleanup)
it('updates FK, invalidates an old motion and resets the scene', async () => {
  render(<App />)
  await screen.findByText('Path validated')
  const x = screen.getByTestId('pose-x').textContent
  fireEvent.change(screen.getByLabelText('Joint 1 slider'), { target: { value: 0 } })
  expect(screen.getByTestId('pose-x').textContent).not.toBe(x)
  expect((screen.getByLabelText('Play') as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByLabelText('Reset scenario'))
  expect(screen.getByTestId('pose-x').textContent).toBe(x)
})
it('changes model, selects a branch and executes a grasp', async () => {
  render(<App />)
  fireEvent.click(screen.getByText('2R', { exact: false, selector: '.models button' }))
  expect(screen.queryByLabelText('Joint 3 slider')).toBeNull()
  fireEvent.click(await screen.findByText(/Elbow down/))
  await screen.findByText('Path validated')
  expect(screen.queryByText('Apply IK')).toBeNull()
  fireEvent.click(screen.getByText('Grasp'))
  expect(+(screen.getByLabelText('Joint 2 angle') as HTMLInputElement).value).toBeGreaterThan(0)
})
it('exposes editable geometry, workspace and joint limits', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('switch', { name: 'Show workspace' }))
  expect(screen.getByText(/samples · approximate/)).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Joint limits and thickness'))
  const limit = screen.getByLabelText('Maximum 1')
  fireEvent.change(limit, { target: { value: 35 } })
  fireEvent.blur(limit)
  expect((screen.getByLabelText('Joint 1 angle') as HTMLInputElement).value).toBe('35.0')
})
it('shows unreachable status and disables motion for an unsolved goal', async () => {
  render(<App />)
  fireEvent.click(screen.getByLabelText('Scenarios'))
  fireEvent.click(screen.getByText('Unreachable target'))
  expect(await screen.findByText('Outside geometric reach')).toBeTruthy()
  expect((screen.getByText('Plan path') as HTMLButtonElement).disabled).toBe(true)
})

it('terminates stale and explicitly cancelled workers even if their replies arrive late', async () => {
  hold.enabled = true
  hold.terminated = 0
  try {
    render(<App />)
    await waitFor(() => expect(hold.late).toHaveLength(1))
    fireEvent.click(screen.getByText('2R', { exact: false, selector: '.models button' }))
    await waitFor(() => expect(hold.late).toHaveLength(2))
    expect(hold.terminated).toBe(1)
    fireEvent.click(screen.getByText('Cancel'))
    expect(hold.terminated).toBe(2)
    expect(screen.getByText('Plan cancelled')).toBeTruthy()
    hold.enabled = false
    fireEvent.click(screen.getByText('Plan path'))
    await screen.findByText('Path validated')
    act(() => hold.late.reverse().forEach((send) => send()))
    fireEvent.click(screen.getByText('Grasp'))
    expect(screen.getByTestId('phase').textContent).toBe('Grasp')
    expect(screen.queryByLabelText('Joint 3 angle')).toBeNull()
    expect(screen.getByText(/Elbow down/)).toBeTruthy()
    expect(screen.getByTestId('baseball')).toBeTruthy()
  } finally {
    hold.enabled = false
    hold.late.length = 0
  }
})
