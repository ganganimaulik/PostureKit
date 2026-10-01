import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DuplicatePatientCodeError, type PatientInput } from '@/data'
import { patientFormValues } from './patient-schema'
import { PatientForm } from './PatientForm'

function setup(onSubmit: (input: PatientInput) => Promise<void> = async () => {}) {
  const user = userEvent.setup()
  const submit = vi.fn<(input: PatientInput) => Promise<void>>(onSubmit)
  render(
    <PatientForm
      defaultValues={patientFormValues(null, 'P-0007')}
      submitLabel="Add patient"
      onSubmit={submit}
      onCancel={() => {}}
    />,
  )
  return { user, submit }
}

describe('PatientForm', () => {
  it('starts with the generated code and only needs a name', async () => {
    const { user, submit } = setup()
    expect(screen.getByLabelText('Patient code')).toHaveValue('P-0007')

    await user.click(screen.getByRole('button', { name: 'Add patient' }))
    expect(await screen.findByText("Enter the patient's name.")).toBeInTheDocument()
    expect(submit).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Full name'), '  Asha Rao ')
    await user.click(screen.getByRole('button', { name: 'Add patient' }))
    expect(submit).toHaveBeenCalledWith({
      patientCode: 'P-0007',
      fullName: 'Asha Rao',
      sex: 'unspecified',
      dob: undefined,
      heightCm: undefined,
      phone: undefined,
      email: undefined,
      notes: undefined,
    })
  })

  it('normalizes the code and converts optional fields', async () => {
    const { user, submit } = setup()
    await user.clear(screen.getByLabelText('Patient code'))
    await user.type(screen.getByLabelText('Patient code'), ' opd 12 ')
    await user.type(screen.getByLabelText('Full name'), 'Vikram Shah')
    await user.click(screen.getByRole('radio', { name: 'Male' }))
    await user.type(screen.getByLabelText('Height (cm)'), '175.25')
    await user.type(screen.getByLabelText('Email'), 'vikram@example.com')
    await user.type(screen.getByLabelText('Phone'), '+91 98765 43210')
    await user.click(screen.getByRole('button', { name: 'Add patient' }))
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        patientCode: 'OPD 12',
        sex: 'male',
        heightCm: 175.3,
        email: 'vikram@example.com',
        phone: '+91 98765 43210',
      }),
    )
  })

  it('shows field errors for invalid values', async () => {
    const { user, submit } = setup()
    await user.type(screen.getByLabelText('Full name'), 'Asha Rao')
    await user.type(screen.getByLabelText('Height (cm)'), '30')
    await user.type(screen.getByLabelText('Email'), 'not-an-email')
    await user.type(screen.getByLabelText('Phone'), 'call me')
    await user.click(screen.getByRole('button', { name: 'Add patient' }))
    expect(await screen.findByText('Enter a height between 50 and 250 cm.')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
    expect(screen.getByText('Use digits, spaces, +, - and brackets.')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(submit).not.toHaveBeenCalled()
  })

  it('rejects a date of birth in the future', async () => {
    const { user } = setup()
    await user.type(screen.getByLabelText('Full name'), 'Asha Rao')
    await user.type(screen.getByLabelText('Date of birth'), '2999-01-01')
    await user.click(screen.getByRole('button', { name: 'Add patient' }))
    expect(await screen.findByText('Enter a date of birth in the past.')).toBeInTheDocument()
  })

  it('shows a duplicate code on the code field', async () => {
    const { user } = setup(async () => {
      throw new DuplicatePatientCodeError('P-0007')
    })
    await user.type(screen.getByLabelText('Full name'), 'Asha Rao')
    await user.click(screen.getByRole('button', { name: 'Add patient' }))
    expect(
      await screen.findByText('Patient code P-0007 is already used by another patient.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Patient code')).toHaveFocus()
  })
})
