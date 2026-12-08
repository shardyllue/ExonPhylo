import axios from "axios";
import type {
    GetFastaGeneProps,
    GetGeneInfoProps,
    GetGenesInfoProps,
    GetTaxonomyProps,
    GeneInfo,
    RawSearchGeneIDsResponse,
    RawTaxonomySearchResponse,
    SearchGeneIDsProps,
    TaxonomyInfo,
} from "./interfaces/api.ncbi";
import type { GeneIDs } from "./interfaces/app";
import { parseGeneInfo } from "./utils/gene";
import { parseFasta, parseNcbiFastaHeader } from "./utils/fasta";
import type { NcbiFastaRecord } from "./utils/fasta";
import { mapWithConcurrency } from "./utils/concurrency";
import { parseTaxonomy } from "./utils/taxonomy";



export class ApplicationAPI {
    private API_ESEARCH = `${import.meta.env.DEV ? "/ncbi" : "https://eutils.ncbi.nlm.nih.gov"}/entrez/eutils/esearch.fcgi`;
    private API_EFETCH = `${import.meta.env.DEV ? "/ncbi" : "https://eutils.ncbi.nlm.nih.gov"}/entrez/eutils/efetch.fcgi`;
    private API_TAXONOMY = `${import.meta.env.DEV ? "/ncbi" : "https://eutils.ncbi.nlm.nih.gov"}/entrez/eutils/`;

    constructor(){}

    private request = async <T>(url: string, config: object): Promise<T> => {
        for (let attempt = 0; attempt < 4; attempt += 1) {
            try {
                const { data } = await axios.get<T>(url, config);
                return data;
            } catch (error) {
                const isRateLimited = axios.isAxiosError(error) && error.response?.status === 429;
                if (!isRateLimited || attempt === 3) {
                    throw error;
                }

                await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
            }
        }

        throw new Error("NCBI request failed");
    };

    public searchGeneIDs = async (props: SearchGeneIDsProps): Promise<GeneIDs> => {
        const { organism, gene, retmax = 20 } = props;
        if (!organism.trim() || !gene.trim()) {
            throw new Error("Organism and gene must not be empty");
        }

        const data = await this.request<RawSearchGeneIDsResponse>(this.API_ESEARCH, {
            params: {
                db: "gene",
                term: `(${organism}) AND (${gene})`,
                retmode: "json",
                retmax,
            }
        })

        return {
            "count" : data.esearchresult.count,
            "ids" : data.esearchresult.idlist
        }
    }

    public getGeneInfo = async (props: GetGeneInfoProps): Promise<GeneInfo> => {
        const { geneID } = props;
        if (!geneID.trim()) {
            throw new Error("Gene ID must not be empty");
        }

        const data = await this.request<string>(this.API_EFETCH, {
            params: {
                db: "gene",
                id: geneID,
                retmode: "xml",
            },
            responseType: "text",
        });

        return parseGeneInfo({ xml: data });
    }

    public getTaxonomy = async (
        props: GetTaxonomyProps,
    ): Promise<TaxonomyInfo> => {
        const organism = props.organism.trim();
        if (!organism) {
            throw new Error("Organism must not be empty");
        }

        const search = await this.request<RawTaxonomySearchResponse>(
            `${this.API_TAXONOMY}esearch.fcgi`,
            {
                params: {
                    db: "taxonomy",
                    term: `${organism}[Scientific Name]`,
                    retmode: "json",
                    retmax: 1,
                },
            },
        );
        const [taxId] = search.esearchresult.idlist;
        if (!taxId) {
            throw new Error(`Taxonomy not found for organism: ${organism}`);
        }

        const xml = await this.request<string>(
            `${this.API_TAXONOMY}efetch.fcgi`,
            {
                params: {
                    db: "taxonomy",
                    id: taxId,
                    retmode: "xml",
                },
                responseType: "text",
            },
        );

        return parseTaxonomy({ xml });
    }

    public getGenesInfo = async (
        props: GetGenesInfoProps,
    ): Promise<GeneInfo[]> => {
        const { geneIDs, concurrency = 2 } = props;

        if (geneIDs.length === 0) {
            throw new Error("Gene IDs must not be empty");
        }

        if (geneIDs.some((geneID) => !geneID.trim())) {
            throw new Error("Gene IDs must not contain empty values");
        }

        return mapWithConcurrency({
            items: geneIDs,
            concurrency,
            mapper: (geneID) => this.getGeneInfo({ geneID }),
        });
    }

    public getFastaGene = async (
        props: GetFastaGeneProps,
    ): Promise<NcbiFastaRecord> => {
        const { id, seqStart, seqStop, strand } = props;
        if (!id.trim() || !Number.isInteger(seqStart) || !Number.isInteger(seqStop) ||
            seqStart < 1 || seqStop < seqStart) {
            throw new Error("Invalid FASTA request parameters");
        }

        const data = await this.request<string>(this.API_EFETCH, {
            params: {
                db: "nuccore",
                id,
                seq_start: seqStart,
                seq_stop: seqStop,
                strand: strand === "minus" ? 2 : 1,
                rettype: "fasta",
                retmode: "text",
            },
            responseType: "text",
        });

        const records = parseFasta({ input: data });
        if (records.length !== 1) {
            throw new Error(`Expected one FASTA record, received ${records.length}`);
        }

        const record = records[0];
        const header = parseNcbiFastaHeader({ header: record.header });
        return { ...header, sequence: record.sequence };
    }
}
