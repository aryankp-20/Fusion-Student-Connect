-- Branch and section are now free text; keep them non-blank and bounded.
alter table students add constraint students_branch_len check (char_length(trim(branch)) between 1 and 40);
alter table students add constraint students_section_len check (char_length(trim(section)) between 1 and 10);
