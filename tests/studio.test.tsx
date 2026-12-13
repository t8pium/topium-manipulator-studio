// @vitest-environment jsdom
import { beforeAll, afterEach, it, expect, vi } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { App } from '../src/app/App'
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
it('updates FK, invalidates an old motion and resets the scene', () => {
  render(<App />)
  const x = screen.getByTestId('pose-x').textContent
  fireEvent.change(screen.getByLabelText('Joint 1 slider'), { target: { value: 0 } })
  expect(screen.getByTestId('pose-x').textContent).not.toBe(x)
  expect((screen.getByLabelText('Play') as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByLabelText('Reset scenario'))
  expect(screen.getByTestId('pose-x').textContent).toBe(x)
})
it('changes model, selects a branch and applies it', () => {
  render(<App />)
  fireEvent.click(screen.getByText('2R', { exact: false, selector: '.models button' }))
  expect(screen.queryByLabelText('Joint 3 slider')).toBeNull()
  fireEvent.click(screen.getByText(/Elbow down/))
  fireEvent.click(screen.getByText('Apply IK'))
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
it('shows unreachable status and disables motion for an unsolved goal', () => {
  render(<App />)
  fireEvent.click(screen.getByLabelText('Scenarios'))
  fireEvent.click(screen.getByText('Unreachable target'))
  expect(screen.getByText('Outside geometric reach')).toBeTruthy()
  expect((screen.getByText('Plan path') as HTMLButtonElement).disabled).toBe(true)
})
