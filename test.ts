import { ApplicationAPI } from "./src/api";





const main = async () => {
    const app = new ApplicationAPI();

    const geneIds = await app.searchGeneIDs({
        organism: "Hemibagrus wyckioides", 
        gene: "YjmC"
    })

    const genesInfo = await app.getGenesInfo({
        geneIDs: geneIds.ids
    })

    console.log(genesInfo)

}

main()

