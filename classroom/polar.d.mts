export interface Vote{build:number;field:number;unit:number}
export interface City extends Vote {levels:number[];water:number;power:number;people:number;food:number;score:number;active:boolean;force:number;yield:number;ballots:number;defense:number}
export interface World {id:string;round:number;ice:number[];cities:City[]}
export const buildings:string[],climate:string[],iceFields:string[]
export function newWorld(id:string):World
export function settle(world:World,orders:Vote[][],protection?:number[]):World
