import { mismoTelefono, telefonoCanonico } from './telefono';

describe('telefonoCanonico', () => {
  it.each([
    '3757550101', '3757 55-0101', '03757 550101', '03757 15 550101', '3757 15-55-0101', '+54 9 3757 550101', '+54 3757 550101', '5493757550101', '0054 9 3757 550101',
  ])('%s es el mismo número', (t) => expect(telefonoCanonico(t)).toBe('3757550101'));

  it('códigos de área de dos y tres dígitos, con el 15', () => {
    expect(telefonoCanonico('011 15 5555 0101')).toBe('1155550101');
    expect(telefonoCanonico('341 15 555 0101')).toBe('3415550101');
  });

  it('de otro país van todos los dígitos, con + o como llega de WhatsApp', () => {
    expect(telefonoCanonico('+55 45 99999-0101')).toBe('5545999990101');
    expect(mismoTelefono('+55 45 99999-0101', '5545999990101')).toBe(true);
  });

  it('muy corto o vacío no es de nadie', () => {
    expect(telefonoCanonico('55-0101')).toBeNull();
    expect(mismoTelefono(null, null)).toBe(false);
    expect(mismoTelefono('', '')).toBe(false);
  });
});
