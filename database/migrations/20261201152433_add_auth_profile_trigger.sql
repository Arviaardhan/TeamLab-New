CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    first_name,
    last_name,
    university,
    study_program,
    primary_skill,
    primary_role
  )
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data ->> 'first_name'), ''),
      NULLIF(SPLIT_PART(TRIM(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), ' ', 1), ''),
      'User'
    ),
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data ->> 'last_name'), ''),
      ''
    ),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'university'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'study_program'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'primary_skill'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'primary_role'), '')
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
