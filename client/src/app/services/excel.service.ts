import { Injectable } from '@angular/core';
import type { WorkBook, WorkSheet } from 'xlsx';
import {Benevole, Stand} from '../models';

const EXCEL_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8';
const EXCEL_EXTENSION = '.xlsx';

@Injectable()
export class ExcelService {

  constructor() { }
  public async multiExportAsExcelBenevoles(benevoles: Benevole[], excelFileName: string): Promise<void> {
    const { utils, write } = await import('xlsx');
    /* generate workbook and add the worksheet */
    const workbook: WorkBook = utils.book_new();

    var worksheet = utils.aoa_to_sheet([
    ]);

    let line = 0;

    benevoles.forEach(benevole => {

      utils.sheet_add_aoa(worksheet, [
        [benevole.nom,
        benevole.prenom,
        benevole.email,
       benevole.telephone
      ]], { origin: line });
      line++;

    });

    utils.book_append_sheet(workbook, worksheet, "benevoles");

    const excelBuffer: any = write(workbook, { bookType: 'xlsx', type: 'array' });
    await this.saveAsExcelFile(excelBuffer, excelFileName);
  }

  public async multiExportAsExcelFile(stands: Stand[], excelFileName: string): Promise<void> {
    const { utils, write } = await import('xlsx');
    /* generate workbook and add the worksheet */
    const workbook: WorkBook = utils.book_new();

    var worksheet = utils.aoa_to_sheet([
    ]);

    let line = 0;

    stands.forEach(stand => {

      utils.sheet_add_aoa(worksheet, [
        [stand.nom],
        []
      ], { origin: line });
      line++;

      console.log(stand);
      stand.croisements.forEach(croisement => {
        utils.sheet_add_aoa(worksheet, [
          [croisement.creneau.plage]
        ], { origin: line });
        line++;
        croisement.benevoles.forEach(benevole => {
          utils.sheet_add_aoa(worksheet, [
            [benevole.prenom +' '+benevole.nom, benevole.email, benevole.telephone]
          ], { origin: line });
          line++;
        });
        utils.sheet_add_aoa(worksheet, [
          []
        ], { origin: line });
        line++;
    });
    utils.sheet_add_aoa(worksheet, [
      []
    ], { origin: line });
    line++;
    utils.sheet_add_aoa(worksheet, [
      []
    ], { origin: line });
    line++;
  });

    utils.book_append_sheet(workbook, worksheet, "stands");

    const excelBuffer: any = write(workbook, { bookType: 'xlsx', type: 'array' });
    await this.saveAsExcelFile(excelBuffer, excelFileName);
  }


  public async exportAsExcelFile(json: any[], excelFileName: string): Promise<void> {
    const { utils, write } = await import('xlsx');

    const worksheet: WorkSheet = utils.json_to_sheet(json);

    const workbook: WorkBook = { Sheets: { 'data': worksheet }, SheetNames: ['data'] };
    const excelBuffer: any = write(workbook, { bookType: 'xlsx', type: 'array' });
    await this.saveAsExcelFile(excelBuffer, excelFileName);
  }

  private async saveAsExcelFile(buffer: any, fileName: string): Promise<void> {
    const { default: saveAs } = await import('file-saver');
    const data: Blob = new Blob([buffer], {
      type: EXCEL_TYPE
    });
    saveAs(data, fileName + '_date_' + new Date().getTime() + EXCEL_EXTENSION);
  }

}
