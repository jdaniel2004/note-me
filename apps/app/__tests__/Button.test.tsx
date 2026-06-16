import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { Button } from '../src/ui/Button';
import { ThemeProvider } from '../src/theme';

function wrap(ui: React.ReactElement) {
  return <ThemeProvider>{ui}</ThemeProvider>;
}

describe('Button', () => {
  it('renders its label', () => {
    render(wrap(<Button label="Pagar" onPress={() => {}} />));
    expect(screen.getByText('Pagar')).toBeTruthy();
  });

  it('fires onPress when tapped', () => {
    const onPress = jest.fn();
    render(wrap(<Button label="Enviar" onPress={onPress} />));
    fireEvent.press(screen.getByText('Enviar'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire onPress when disabled', () => {
    const onPress = jest.fn();
    render(wrap(<Button label="Bloqueado" onPress={onPress} disabled />));
    fireEvent.press(screen.getByText('Bloqueado'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
