import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "./api";

export const useClients = (period: string) =>
  useQuery({ queryKey: ["clients", period], queryFn: () => api.clients(period), placeholderData: keepPreviousData });

export const useClient = (id: number, period: string, year: number) =>
  useQuery({ queryKey: ["client", id, period, year], queryFn: () => api.client(id, period, year), placeholderData: keepPreviousData });
