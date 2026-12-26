export interface DatabaseEndpointConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  name: string;
}

export interface DatabaseConfig {
  writerDB: DatabaseEndpointConfig;
  readerDB: DatabaseEndpointConfig;
  sync: boolean;
  logging: boolean;
}