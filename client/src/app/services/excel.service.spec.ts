import { ExcelService } from './excel.service';

describe('ExcelService – export à la demande', () => {
  it('produit un classeur lisible et déclenche son téléchargement après les imports différés', async () => {
    const createUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:excel-test');
    spyOn(URL, 'revokeObjectURL');
    // Empêcher un véritable téléchargement dans le navigateur de test.
    const click = spyOn(HTMLAnchorElement.prototype, 'dispatchEvent').and.returnValue(true);
    jasmine.clock().install();
    try {
      const rows = [{ nom: 'Bénévole', prenom: 'Élodie', email: 'elodie@example.org' }];
      await new ExcelService().exportAsExcelFile(rows, 'Benevoles');
      jasmine.clock().tick(0);

      expect(createUrl).toHaveBeenCalledTimes(1);
      expect(click).toHaveBeenCalled();
      const blob = createUrl.calls.mostRecent().args[0] as Blob;
      const { read, utils } = await import('xlsx');
      const workbook = read(await blob.arrayBuffer(), { type: 'array' });
      expect(utils.sheet_to_json(workbook.Sheets['data'])).toEqual(rows);
      jasmine.clock().tick(40_000);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:excel-test');
    } finally {
      jasmine.clock().uninstall();
    }
  });
});
