import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmByTypingDialog } from './ConfirmByTypingDialog'

function Harness({ onConfirm }: { onConfirm: () => Promise<void> }) {
  const [open, setOpen] = useState(true)
  return (
    <ConfirmByTypingDialog
      open={open}
      onOpenChange={setOpen}
      title="Delete all data?"
      description="This can't be undone."
      confirmText="DELETE"
      confirmLabel="Delete all data"
      onConfirm={onConfirm}
    />
  )
}

describe('ConfirmByTypingDialog', () => {
  it('only confirms once the exact text is typed', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn<() => Promise<void>>(async () => {})
    render(<Harness onConfirm={onConfirm} />)

    const confirm = await screen.findByRole('button', { name: 'Delete all data' })
    const input = screen.getByLabelText(/to confirm/)
    expect(confirm).toBeDisabled()

    await user.type(input, 'delete')
    expect(confirm).toBeDisabled()

    await user.clear(input)
    await user.type(input, 'DELETE{Enter}')
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1))
  })

  it('cancel closes without confirming', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn<() => Promise<void>>(async () => {})
    render(<Harness onConfirm={onConfirm} />)
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
