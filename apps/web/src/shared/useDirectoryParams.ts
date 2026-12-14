import { createContext, useContext } from "react";
import { useSearchParams, type NavigateOptions } from "react-router-dom";

type DirectoryParams = [
  URLSearchParams,
  (next: URLSearchParams, options?: NavigateOptions) => void,
];

export const DirectoryParamsContext = createContext<DirectoryParams | null>(
  null,
);

export function useDirectoryParams(): DirectoryParams {
  const local = useContext(DirectoryParamsContext);
  const route = useSearchParams();
  return local ?? route;
}
