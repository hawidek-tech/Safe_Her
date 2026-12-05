import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AxiosError, type AxiosResponse } from 'axios';
import { I18nProvider } from '../i18n';
import { SafeWordSettings, type VoiceState } from '../components/SafeWordSettings';
import { cancelWindowFor, normalizeSafeWord, validateSafeWord } from '../utils/safeword';

/** Builds the error the real API returns for a 400 validation failure. */
function apiValidationError(path: string, message: string) {
  const response = { status: 400, data: { success: false, error: { code: 'BAD_REQUEST', message: 'Some fields need attention', details: [{ path, message }] } } };
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, response as AxiosResponse);
}

function setup(voice: Partial<VoiceState> = {}, onUpdate = vi.fn().mockResolvedValue(undefined)) {
  render(
    <I18nProvider>
      <SafeWordSettings voice={{ enabled: false, phrase: null, language: 'en-US', ...voice }} onUpdate={onUpdate} />
    </I18nProvider>,
  );
  const input = screen.getByLabelText('Your activation phrase') as HTMLInputElement;
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save SafeWord' }));
  return { onUpdate, input, save };
}

describe('validateSafeWord (shared rules)', () => {
  it('normalises spaces and applies the same limits as the server', () => {
    expect(normalizeSafeWord('  blue \t  umbrella  ')).toBe('blue umbrella');
    expect(validateSafeWord('   ').error).toBe('empty');
    expect(validateSafeWord('umbrella').error).toBeNull(); // one word is enough (rule changed 2026-12-05)
    expect(validateSafeWord('blue umbrella').error).toBeNull();
    expect(validateSafeWord(`${'a'.repeat(29)} ${'b'.repeat(30)}`).error).toBeNull(); // 60
    expect(validateSafeWord(`${'a'.repeat(30)} ${'b'.repeat(30)}`).error).toBe('tooLong'); // 61
  });
});

describe('SafeWordSettings', () => {
  it('empty phrase: shows a clear message and sends nothing', () => {
    const { onUpdate, save } = setup();
    save();
    expect(screen.getByText('Enter your SafeWord — at least one word.')).toBeInTheDocument();
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('one-word phrase: accepted and saved', async () => {
    const { onUpdate, input, save } = setup();
    fireEvent.change(input, { target: { value: 'umbrella' } });
    expect(screen.queryByRole('alert')).toBeNull();
    save();
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith({ phrase: 'umbrella' }));
  });

  it('two-word phrase: saves only the phrase', async () => {
    const { onUpdate, input, save } = setup();
    fireEvent.change(input, { target: { value: 'blue umbrella' } });
    save();
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith({ phrase: 'blue umbrella' }));
    expect(await screen.findByText('SafeWord saved.')).toBeInTheDocument();
  });

  it('multiple spaces: normalised before saving', async () => {
    const { onUpdate, input, save } = setup();
    fireEvent.change(input, { target: { value: '   blue     umbrella   ' } });
    save();
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith({ phrase: 'blue umbrella' }));
  });

  it('over 60 characters: shows the length and sends nothing', () => {
    const { onUpdate, input, save } = setup();
    fireEvent.change(input, { target: { value: `${'a'.repeat(30)} ${'b'.repeat(35)}` } });
    save();
    expect(screen.getByRole('alert')).toHaveTextContent('at most 60 characters (now 66)');
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('server validation error is shown verbatim and the typed phrase is kept', async () => {
    const onUpdate = vi.fn().mockRejectedValue(apiValidationError('phrase', 'Use at least one word'));
    const { input, save } = setup({}, onUpdate);
    fireEvent.change(input, { target: { value: 'blue umbrella' } });
    save();
    expect(await screen.findByText('Use at least one word')).toBeInTheDocument();
    expect(screen.queryByText('Some fields need attention')).toBeNull();
    expect(input.value).toBe('blue umbrella');
  });

  it('unsupported language: shows the server message; language change sends only the language', async () => {
    const onUpdate = vi.fn().mockRejectedValue(apiValidationError('language', 'This recognition language is not supported'));
    setup({ phrase: 'blue umbrella' }, onUpdate);
    fireEvent.change(screen.getByLabelText('Recognition language'), { target: { value: 'am-ET' } });
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith({ language: 'am-ET' }));
    expect(await screen.findByText('This recognition language is not supported')).toBeInTheDocument();
  });

  it('enabling without a saved phrase is not possible and explains why', () => {
    const { onUpdate, input } = setup();
    fireEvent.change(input, { target: { value: 'typed but not saved' } });
    const toggle = screen.getByRole('switch');
    expect(toggle).toBeDisabled();
    expect(screen.getByText('Save a SafeWord before turning on voice activation.')).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('toggle sends only `enabled` (an unsaved draft is never sent with it) and shows server refusal', async () => {
    const onUpdate = vi.fn().mockRejectedValue(apiValidationError('enabled', 'Save a SafeWord before turning on voice activation'));
    const { input } = setup({ phrase: 'blue umbrella' }, onUpdate);
    fireEvent.change(input, { target: { value: 'green door' } });
    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith({ enabled: true }));
    expect(await screen.findByRole('alert')).toHaveTextContent('before turning on voice activation');
    expect(input.value).toBe('green door');
  });

  it('shows the saved phrase returned by the server', () => {
    const { input } = setup({ phrase: 'purple lantern', enabled: true });
    expect(input.value).toBe('purple lantern');
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  });
});


describe('voice trigger cancel countdown (launch audit)', () => {
  it('a SafeWord voice match always gets at least 5 seconds to cancel, even if the setting is 0', () => {
    expect(cancelWindowFor('VOICE', 0)).toBe(5);
    expect(cancelWindowFor('VOICE', 10)).toBe(10);
    expect(cancelWindowFor('VOICE', undefined)).toBe(5);
  });
  it('other triggers keep the user setting (0 allowed for a deliberate button press)', () => {
    expect(cancelWindowFor('BUTTON', 0)).toBe(0);
    expect(cancelWindowFor('RAPID_PRESS', 15)).toBe(15);
  });
});
