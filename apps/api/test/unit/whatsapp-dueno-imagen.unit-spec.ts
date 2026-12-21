import sharp from 'sharp';
import { armarPlaca } from '../../src/image-studio/placa';
import { ImageStudioService } from '../../src/image-studio/image-studio.service';
import { deQueEsLaImagen, esPedidoDeImagen, fondoPedido, pideConPrecio, precioContestado, precioEnElTexto, productoDeLaCharla, productoNombrado } from '../../src/whatsapp/whatsapp-dueno-imagen';
import { aplicarLoDicho, listaDeLaTanda, nombreDicho, sonVariosPorLoEscrito } from '../../src/whatsapp/whatsapp-dueno-tanda';

describe('entender el pedido de una imagen', () => {
  it.each([
    'Me podrías hacer una imagen para publicarlo con el precio', 'haceme un flyer', 'armame una placa del termo', 'necesito una imagen para el estado', 'mejorá la foto',
    'sacale el fondo', 'ponele fondo de madera', 'sacale la mano a la foto', 'haceme otra imagen', 'quiero una foto profesional del mate', 'me hacés un posteo para instagram?',
    // 20/12/2026: a la primera, Orbi contestó que no podía hacer imágenes.
    'Me puedes pasar una imagen de eso para publicarlo como historia', 'me podés mandar una foto de ese mate para publicar?', 'podrías enviarme una imagen del termo', 'pasame una placa',
    'mandame otra imagen', 'me pasás una imagen para el estado?', 'me harías una imagen del mate?', 'haceme una historia', 'pasame algo para publicar', 'necesito algo para las historias', 'dame una imagen del mate',
  ])('"%s" lo es', (t) => expect(esPedidoDeImagen(t)).toBe(true));

  it.each([
    'sacá la foto 2', 'cambiá la foto de la remera', 'quiero ver diseños', 'mate imperial 35 mil', 'cambiá la imagen de la portada', 'ponele otro banner', '¿cómo hago una placa?',
    'agregale esta foto al buzo', 'hacé un descuento del 10%', 'poné el color de fondo de la tienda en negro', 'haceme un cupón para las remeras',
    // Acá la imagen la manda él.
    'te paso una imagen', 'ahora te mando una foto del mate', '¿te puedo pasar una imagen?', 'me mandaron una imagen del proveedor', 'pasame un estado de cuenta', 'pasame el estado del pedido 12',
    'pasame los pedidos', 'mandame el link', 'quiero escribir la historia de mi tienda',
  ])('"%s" no', (t) => expect(esPedidoDeImagen(t)).toBe(false));

  it('el precio, como se escribe', () => {
    expect(precioEnElTexto('ponele 25 mil')).toBe(25000);
    expect(precioEnElTexto('$25.000 el precio')).toBe(25000);
    expect(precioEnElTexto('sale 25k.')).toBe(25000);
    expect(precioEnElTexto('25 lucas')).toBe(25000);
    expect(precioEnElTexto('de la foto 2')).toBeUndefined();
    expect(precioContestado('800')).toBe(800);
    expect(precioContestado('sin precio')).toBe('sin');
    expect(precioContestado('¿cuánto vendí hoy?')).toBeUndefined();
  });

  it('el fondo: uno del catálogo, el que describe, o ninguno; el material del producto no cuenta', () => {
    expect(fondoPedido('ponele fondo de madera')).toEqual({ estilo: 'madera' });
    expect(fondoPedido('sacale el fondo')).toEqual({ estilo: 'blanco_liso' });
    expect(fondoPedido('con un fondo de una cocina moderna')).toEqual({ escena: 'una cocina moderna' });
    expect(fondoPedido('haceme una imagen del mate de madera')).toEqual({});
  });

  it('con precio si es para publicar; si solo quiere la foto mejor, no', () => {
    expect(pideConPrecio('haceme una imagen para publicarlo con el precio')).toBe(true);
    expect(pideConPrecio('haceme un flyer')).toBe(true);
    expect(pideConPrecio('mejorá la foto')).toBe(false);
    expect(pideConPrecio('una imagen para publicar sin precio')).toBe(false);
  });

  it('"de eso" o sin decirlo es lo que venían hablando; si nombra algo, no', () => {
    for (const t of ['Me puedes pasar una imagen de eso para publicarlo como historia', 'haceme una imagen para publicar', 'una placa de ese mate', 'mandame una imagen para la historia', 'un posteo de oferta para instagram']) {
      expect(deQueEsLaImagen(t)).toBe('eso');
    }
    for (const t of ['haceme una placa del termo', 'una imagen de la remera negra', 'haceme un flyer para el buzo']) expect(deQueEsLaImagen(t)).toBe('otro');
  });

  it('el último producto nombrado en la charla, con el nombre completo', () => {
    const ps = ['Mate', 'Mate de algarrobo', 'Mate camionero de calabaza', 'Termo'].map((name, i) => ({ id: String(i), name }));
    expect(productoDeLaCharla(['Dale', 'Listo ✅ Cambiar "Mate de algarrobo": precio a $18.000', 'Acá va el Mate camionero de calabaza'], ps).uno?.id).toBe('1');
    expect(productoDeLaCharla(['Podrías poner en oferta los mates de algarrobo'], ps).uno?.id).toBe('1');
    expect(productoDeLaCharla(['Tenés Termo y Mate de algarrobo sin stock'], ps).varios?.map((p) => p.name)).toEqual(['Mate de algarrobo', 'Termo']);
    expect(productoDeLaCharla(['Hoy vendiste $10.000'], ps)).toEqual({});
  });

  it('encuentra el producto que nombra', () => {
    const ps = ['Mate imperial de cuero', 'Termo Stanley 1L', 'Remera God Bless negra', 'Remera God Bless blanca'].map((name, i) => ({ id: String(i), name }));
    expect(productoNombrado('haceme una placa del termo', ps).uno?.name).toBe('Termo Stanley 1L');
    expect(productoNombrado('un flyer de la god bless negra', ps).uno?.name).toBe('Remera God Bless negra');
    expect(productoNombrado('un flyer de las remeras god bless', ps).varios).toHaveLength(2);
    expect(productoNombrado('haceme una imagen para publicar con el precio', ps)).toEqual({});
  });
});

describe('varios productos por foto', () => {
  const dos = [{ fotos: ['a'], nombre: 'Mate' }, { fotos: ['b'], nombre: 'Termo' }];

  it('los precios por número, en renglones o seguidos, o "todos"', () => {
    expect(aplicarLoDicho(dos, '1: 25000, tengo 3, 2: 40 mil')?.map((p) => p.dicho)).toEqual(['25000, tengo 3', '40 mil']);
    expect(aplicarLoDicho(dos, '1) 25.000\n2) 40.000')?.map((p) => p.dicho)).toEqual(['25.000', '40.000']);
    expect(aplicarLoDicho(dos, '25 mil y tengo 2\n40 mil y tengo 1')?.map((p) => p.dicho)).toEqual(['25 mil y tengo 2', '40 mil y tengo 1']);
    expect(aplicarLoDicho(dos, 'todos a 25 mil')?.every((p) => p.dicho === 'todos a 25 mil')).toBe(true);
    expect(aplicarLoDicho(dos, 'subí la remera a 25000')).toBeNull();
    expect(aplicarLoDicho(dos, '¿cuánto vendí hoy?')).toBeNull();
  });

  it('sacar uno y juntar dos fotos del mismo', () => {
    expect(aplicarLoDicho(dos, '1: 25000\n2: no')).toHaveLength(1);
    expect(aplicarLoDicho(dos, '1: 25000\n2: es el mismo que el 1')).toEqual([{ fotos: ['a', 'b'], nombre: 'Mate', dicho: '25000' }]);
  });

  it('el nombre que escribió vale más que el de la foto, y "todos a 25 mil" no es un nombre', () => {
    expect(nombreDicho('Nombre: God Bless negro $45.000')).toBe('God Bless negro');
    expect(nombreDicho('Mate camionero a 40 mil')).toBe('Mate camionero');
    expect(nombreDicho('todos a 25 mil')).toBeUndefined();
    expect(nombreDicho('tengo 3')).toBeUndefined();
    expect(listaDeLaTanda([{ fotos: ['a'], nombre: 'Mate', categoria: 'Bazar', dicho: 'todos a 25 mil' }])).toBe('- Mate (categoría Bazar): todos a 25 mil');
  });

  it('son varios solo si cada foto trae lo suyo', () => {
    expect(sonVariosPorLoEscrito([{ fotos: ['a'], texto: 'Remera 45 mil' }, { fotos: ['b'], texto: 'Buzo 60 mil' }])).toBe(true);
    expect(sonVariosPorLoEscrito([{ fotos: ['a'], texto: 'Remera 45 mil' }, { fotos: ['b'], texto: '' }])).toBe(false);
    expect(sonVariosPorLoEscrito([{ fotos: ['a'], texto: 'la roja' }, { fotos: ['b'], texto: 'la azul' }])).toBe(false);
  });
});

describe('la placa y el motor', () => {
  const original = process.env.FONDO_IA_MANTENIMIENTO;
  beforeAll(() => { process.env.FONDO_IA_MANTENIMIENTO = 'false'; });
  afterAll(() => {
    if (original === undefined) delete process.env.FONDO_IA_MANTENIMIENTO;
    else process.env.FONDO_IA_MANTENIMIENTO = original;
  });
  const lisa = () => sharp({ create: { width: 300, height: 400, channels: 3, background: '#ffffff' } }).jpeg().toBuffer();
  /** Cuántos píxeles oscuros hay en la franja de abajo: con una tipografía que el servidor no tiene, daría 0. */
  const tinta = async (b: Buffer) => {
    const px = await sharp(b).extract({ left: 0, top: 1090, width: 1080, height: 250 }).greyscale().raw().toBuffer();
    return px.filter((v) => v < 100).length;
  };

  it('sale en 1080 × 1350 con el nombre y el precio escritos', async () => {
    const b = await armarPlaca({ foto: await lisa(), nombre: 'Campera de jean oversize con corderito, capucha y cinturón 🧉', precio: 1250000, direccion: 'una-tienda-con-nombre-largo.orbita.site' });
    const m = await sharp(b).metadata();
    expect([m.width, m.height]).toEqual([1080, 1350]);
    expect(await tinta(b)).toBeGreaterThan(8000);
  });

  const estudio = (editImage: jest.Mock, avanzado = true) => {
    const svc = new ImageStudioService({ hasActiveAddon: jest.fn().mockResolvedValue(avanzado) } as any, {} as any, { editImage } as any, {} as any, { get: () => undefined } as any);
    const recorte = jest.spyOn(svc, 'generateBackground').mockResolvedValue({ base64: Buffer.from('recorte').toString('base64'), mimeType: 'image/jpeg' } as any);
    return { svc, recorte };
  };
  const foto = { buffer: Buffer.from('x'), mimetype: 'image/jpeg' };

  it('sin mano va el recorte local; con mano, la IA; si la IA falla, el recorte', async () => {
    const editImage = jest.fn().mockResolvedValue({ buffer: Buffer.from('ia'), mimeType: 'image/jpeg' });
    const { svc, recorte } = estudio(editImage);
    expect((await svc.imagenParaPublicar('b', foto, { limpiar: false })).motor).toBe('recorte');
    expect(editImage).not.toHaveBeenCalled();
    expect((await svc.imagenParaPublicar('b', foto, { limpiar: true })).motor).toBe('ia');
    expect(editImage.mock.calls[0][0]).toContain('Remove the hand');
    editImage.mockRejectedValueOnce(new Error('sin cuota'));
    expect((await svc.imagenParaPublicar('b', foto, { limpiar: true, estilo: 'madera' })).motor).toBe('recorte');
    expect(recorte).toHaveBeenLastCalledWith('b', foto, 'madera');
  });

  it('sin el paquete Avanzado no hace nada', async () => {
    const editImage = jest.fn();
    await expect(estudio(editImage, false).svc.imagenParaPublicar('b', foto, { limpiar: true })).rejects.toThrow();
    expect(editImage).not.toHaveBeenCalled();
  });
});
