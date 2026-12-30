// SPDX-License-Identifier: AGPL-3.0-or-later
import { pictureShape } from '../../src/domain/pictureShape';

const pictures: [string, string, number][] = [
  [
    'a JPEG',
    'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAFA3PEY8MlBGQUZaVVBfeMiCeG5uePWvuZHI////////////////////////////////////////////////////2wBDAVBaWnhpeOuCguv/////////////////////////////////////////////////////////////////////////wAARCAAuAB4DASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCGiiikaBRRRQAUUUUAFFFFABRRRQAUUUUAf//Z',
    30 / 46,
  ],
  [
    'a JPEG that loads in steps',
    'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAFA3PEY8MlBGQUZaVVBfeMiCeG5uePWvuZHI////////////////////////////////////////////////////2wBDAVBaWnhpeOuCguv/////////////////////////////////////////////////////////////////////////wgARCAAeAC4DASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAL/xAAWAQEBAQAAAAAAAAAAAAAAAAAAAQL/2gAMAwEAAhADEAAAAYE0AAAAB//EABQQAQAAAAAAAAAAAAAAAAAAAED/2gAIAQEAAQUCR//EABQRAQAAAAAAAAAAAAAAAAAAACD/2gAIAQMBAT8BX//EABQRAQAAAAAAAAAAAAAAAAAAACD/2gAIAQIBAT8BX//EABQQAQAAAAAAAAAAAAAAAAAAAED/2gAIAQEABj8CR//EABQQAQAAAAAAAAAAAAAAAAAAAED/2gAIAQEAAT8hR//aAAwDAQACAAMAAAAQCCCCCC//xAAUEQEAAAAAAAAAAAAAAAAAAAAg/9oACAEDAQE/EF//xAAUEQEAAAAAAAAAAAAAAAAAAAAg/9oACAECAQE/EF//xAAUEAEAAAAAAAAAAAAAAAAAAABA/9oACAEBAAE/EEf/2Q==',
    46 / 30,
  ],
  [
    'a JPEG with a long note before its size',
    'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD//gEueHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4/9sAQwBQNzxGPDJQRkFGWlVQX3jIgnhubnj1r7mRyP///////////////////////////////////////////////////9sAQwFQWlp4aXjrgoLr/////////////////////////////////////////////////////////////////////////8AAEQgALwAfAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4u',
    31 / 47,
  ],
  [
    'a PNG',
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABQAAAEsCAIAAABMtQQuAAAAVElEQVR4nO3LMQEAAAQAMKQRUXwdPJ7tX053XNV5yrIsy7Isy7Isy7Isy7Isy7Isy7Isy7Isy7Isy7Isy7Isy7Isy7Isy7Isy7Isy7Isy7Isy/JbXuyRAyAGAwpEAAAAAElFTkSuQmCC',
    20 / 300,
  ],
  [
    'a GIF',
    'data:image/gif;base64,R0lGODdhLAHIAIEAAHgoKAAAAAAAAAAAACwAAAAALAHIAEAI/wABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqTJkyhTqlzJsqXLlzBjypxJs6bNmzhz6tzJs6fPn0CDCh1KtKjRo0iTKl3KtKnTp1CjSp1KtarVq1izat3KtavXr2DDih1LtqzZs2jTql3Ltq3bt3Djyp1Lt67du3jz6t3Lt6/fv4ADCx5MuLDhw4gTK17MuLHjx5AjS55MubLly5gza97MubPnz6BDix5NurTp06hTq17NurXr17Bjy55Nu7bt27hz697Nu7fv38CDCx9OvLjx48iTK1/OvLnz59CjS59Ovbr169iza9/Ovbv37+DDi5QfT768+fPo06tfz769+/fw48ufT7++/fv48+vfz7+///8ABijggAQWaOCBCCao4IIMNujggxBGKOGEFFZo4YUYZqjhhhx26OGHIIYo4ogklmjiiSimqOKKLLbo4oswxijjjDTWaOONOOao44489ujjj0AGKeSQRBZp5JFIJqnkkkw26eSTUEYp5ZRUVmnllVhmuWNAADs=',
    300 / 200,
  ],
  [
    'a WebP',
    'data:image/webp;base64,UklGRjwAAABXRUJQVlA4IDAAAAAQAwCdASoSABsAP5nG22U5MaynKAgDIDMJZQDM0BanFAAA/uHC7A9soE82M0aAAAA=',
    18 / 27,
  ],
  [
    'a lossless WebP',
    'data:image/webp;base64,UklGRiwAAABXRUJQVlA4TCAAAAAvK4FwAAdQlOIVpf8BBWkbMPMv/zai/yn8x3/8x3/TAw==',
    300 / 451,
  ],
  [
    'a WebP with see-through parts',
    'data:image/webp;base64,UklGRlQBAABXRUJQVlA4WAoAAAAQAAAALAEAwwEAQUxQSAoAAAABB9CxiAhERP8DVlA4ICQBAADQIACdASotAcQBP83m8XO/uDOsoAgD8DmJaW7hd2EbQAnsA99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99scAAP7/lpM3gAAAAAAAAAAAAAAAAAAA',
    301 / 452,
  ],
];

test.each(pictures)('reads the shape of %s', (_, uri, shape) => {
  expect(pictureShape(uri)).toBeCloseTo(shape, 6);
});

test.each([
  ['nothing', undefined],
  ['an address on the web', 'https://example.org/a.jpg'],
  ['a picture cut short', 'data:image/jpeg;base64,/9j/'],
  ['a few letters', 'data:image/png;base64,AA'],
  ['another kind of file', 'data:image/heic;base64,AAAAGGZ0eXBoZWlj'],
])('says nothing of %s', (_, uri) => {
  expect(pictureShape(uri)).toBeNull();
});
