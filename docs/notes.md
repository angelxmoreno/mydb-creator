
what I had in mind was simpler. remove the create.ts file and create src/commands/project.ts it should have 1 optional
argument, "project name". the default behavior is to create a lowercase underscore version of the project name, create a
database, username and password with that inflected name. each one of those (database, name,password) are options to
override. if no argument is pass then we ask the user for those 1 at a time.

I am thinking we are gonna need a few mysql function. please explain why we have grant, identifgier, password all as
separate files
